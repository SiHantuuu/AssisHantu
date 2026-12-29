import calendar
from datetime import UTC, date, datetime, timedelta
from decimal import Decimal
from typing import Annotated, Any, Literal
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.money import (
    MoneyCategory,
    MonthlyBudget,
    RecurringTransaction,
    Subscription,
    Transaction,
    Wallet,
)
from app.models.system import User
from app.services.money_advanced import monthly_equivalent
from app.services.money_core import _month_bounds_utc

JAKARTA_TZ = ZoneInfo("Asia/Jakarta")
router = APIRouter(tags=["finance-smart"], dependencies=[Depends(get_current_user)])


def advance_recurring_date(d: date, frequency: str) -> date:
    if frequency == "daily":
        return d + timedelta(days=1)
    if frequency == "weekly":
        return d + timedelta(days=7)
    next_month = 1 if d.month == 12 else d.month + 1
    next_year = d.year + 1 if d.month == 12 else d.year
    last_day = calendar.monthrange(next_year, next_month)[1]
    return date(next_year, next_month, min(d.day, last_day))


def _prev_month_year(month_year: str) -> str:
    year, month = map(int, month_year.split("-"))
    if month == 1:
        return f"{year - 1:04d}-12"
    return f"{year:04d}-{month - 1:02d}"


class RecurringTxCreate(BaseModel):
    type: Literal["income", "expense"]
    amount: Decimal = Field(gt=0)
    wallet_id: int
    category_id: int | None = None
    note: str = Field(min_length=1, max_length=200)
    frequency: Literal["daily", "weekly", "monthly"]
    next_run_date: date
    execution_mode: Literal["auto", "confirm"] = "auto"
    is_active: bool = True


class RecurringTxUpdate(BaseModel):
    type: Literal["income", "expense"] | None = None
    amount: Decimal | None = Field(default=None, gt=0)
    wallet_id: int | None = None
    category_id: int | None = None
    note: str | None = Field(default=None, min_length=1, max_length=200)
    frequency: Literal["daily", "weekly", "monthly"] | None = None
    next_run_date: date | None = None
    execution_mode: Literal["auto", "confirm"] | None = None
    is_active: bool | None = None


class RecurringTxResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    type: str
    amount: Decimal
    wallet_id: int
    category_id: int | None
    note: str
    frequency: str
    next_run_date: date
    execution_mode: str
    is_active: bool
    created_at: datetime


class BudgetCopyRequest(BaseModel):
    target_month: str = Field(pattern=r"^\d{4}-\d{2}$")


@router.get("/recurring-transactions", response_model=list[RecurringTxResponse])
def list_recurring(
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> list[RecurringTransaction]:
    return list(
        db.scalars(
            select(RecurringTransaction)
            .where(RecurringTransaction.user_id == current_user.id)
            .order_by(RecurringTransaction.next_run_date.asc(), RecurringTransaction.id.desc())
        ).all()
    )


@router.post(
    "/recurring-transactions",
    response_model=RecurringTxResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_recurring(
    payload: RecurringTxCreate,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> RecurringTransaction:
    wallet = db.scalar(
        select(Wallet).where(Wallet.id == payload.wallet_id, Wallet.user_id == current_user.id)
    )
    if wallet is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Dompet tidak ditemukan")
    if payload.category_id is not None:
        cat = db.scalar(
            select(MoneyCategory).where(
                MoneyCategory.id == payload.category_id, MoneyCategory.user_id == current_user.id
            )
        )
        if cat is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Kategori tidak ditemukan"
            )
    rec = RecurringTransaction(user_id=current_user.id, **payload.model_dump())
    db.add(rec)
    db.commit()
    db.refresh(rec)
    return rec


@router.patch("/recurring-transactions/{rec_id}", response_model=RecurringTxResponse)
def update_recurring(
    rec_id: int,
    payload: RecurringTxUpdate,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> RecurringTransaction:
    rec = db.scalar(
        select(RecurringTransaction).where(
            RecurringTransaction.id == rec_id, RecurringTransaction.user_id == current_user.id
        )
    )
    if rec is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Transaksi berulang tidak ditemukan"
        )
    updates = payload.model_dump(exclude_unset=True)
    if "wallet_id" in updates and updates["wallet_id"] is not None:
        wallet = db.scalar(
            select(Wallet).where(
                Wallet.id == updates["wallet_id"], Wallet.user_id == current_user.id
            )
        )
        if wallet is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Dompet tidak ditemukan"
            )
    if "category_id" in updates and updates["category_id"] is not None:
        cat = db.scalar(
            select(MoneyCategory).where(
                MoneyCategory.id == updates["category_id"],
                MoneyCategory.user_id == current_user.id,
            )
        )
        if cat is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Kategori tidak ditemukan"
            )
    for k, v in updates.items():
        setattr(rec, k, v)
    db.commit()
    db.refresh(rec)
    return rec


@router.post("/recurring-transactions/{rec_id}/run-now", response_model=RecurringTxResponse)
def run_recurring_now(
    rec_id: int,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> RecurringTransaction:
    rec = db.scalar(
        select(RecurringTransaction).where(
            RecurringTransaction.id == rec_id, RecurringTransaction.user_id == current_user.id
        )
    )
    if rec is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Transaksi berulang tidak ditemukan"
        )
    wallet = db.scalar(
        select(Wallet).where(Wallet.id == rec.wallet_id, Wallet.user_id == current_user.id)
    )
    if wallet is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Dompet tidak ditemukan")

    db.add(
        Transaction(
            user_id=current_user.id,
            type=rec.type,
            amount=rec.amount,
            wallet_id=wallet.id,
            category_id=rec.category_id,
            note=f"[Rutin] {rec.note}",
        )
    )
    rec.next_run_date = advance_recurring_date(rec.next_run_date, rec.frequency)
    db.commit()
    db.refresh(rec)
    return rec


@router.delete("/recurring-transactions/{rec_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_recurring(
    rec_id: int,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> None:
    rec = db.scalar(
        select(RecurringTransaction).where(
            RecurringTransaction.id == rec_id, RecurringTransaction.user_id == current_user.id
        )
    )
    if rec is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Transaksi berulang tidak ditemukan"
        )
    db.delete(rec)
    db.commit()


@router.post("/budgets/copy-previous")
def copy_previous_budgets(
    payload: BudgetCopyRequest,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> dict[str, int | str]:
    prev_month = _prev_month_year(payload.target_month)
    prev_rows = db.scalars(
        select(MonthlyBudget).where(
            MonthlyBudget.user_id == current_user.id,
            MonthlyBudget.month_year == prev_month,
        )
    ).all()
    if not prev_rows:
        return {"copied": 0, "source_month": prev_month, "target_month": payload.target_month}

    copied = 0
    for row in prev_rows:
        stmt = (
            pg_insert(MonthlyBudget)
            .values(
                user_id=current_user.id,
                category_id=row.category_id,
                month_year=payload.target_month,
                limit_amount=row.limit_amount,
                rollover_enabled=row.rollover_enabled,
            )
            .on_conflict_do_nothing(constraint="uq_monthly_budgets_user_cat_month")
        )
        res = db.execute(stmt)
        copied += res.rowcount or 0
    db.commit()
    return {"copied": copied, "source_month": prev_month, "target_month": payload.target_month}


@router.get("/reports/insights")
def get_finance_insights(
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
    month: str | None = Query(default=None, pattern=r"^\d{4}-\d{2}$"),
) -> dict[str, Any]:
    now_jkt = datetime.now(JAKARTA_TZ)
    today = now_jkt.date()
    target_month = month or f"{today.year:04d}-{today.month:02d}"
    year, mon = map(int, target_month.split("-"))
    last_day = calendar.monthrange(year, mon)[1]
    days_left = max(1, (last_day - today.day + 1)) if target_month == f"{today.year:04d}-{today.month:02d}" else last_day

    # This week vs average of previous 4 weeks
    week_ago_utc = datetime.now(UTC) - timedelta(days=7)
    five_weeks_ago_utc = datetime.now(UTC) - timedelta(days=35)

    this_week_exp = Decimal(
        db.scalar(
            select(func.coalesce(func.sum(Transaction.amount + Transaction.admin_fee), 0)).where(
                Transaction.user_id == current_user.id,
                Transaction.type == "expense",
                Transaction.transaction_date >= week_ago_utc,
            )
        )
        or 0
    )
    prev_4w_exp = Decimal(
        db.scalar(
            select(func.coalesce(func.sum(Transaction.amount + Transaction.admin_fee), 0)).where(
                Transaction.user_id == current_user.id,
                Transaction.type == "expense",
                Transaction.transaction_date >= five_weeks_ago_utc,
                Transaction.transaction_date < week_ago_utc,
            )
        )
        or 0
    )
    avg_weekly_exp = prev_4w_exp / Decimal("4")
    week_change_pct = (
        round(float(((this_week_exp - avg_weekly_exp) / avg_weekly_exp) * Decimal("100")), 1)
        if avg_weekly_exp > 0
        else 0.0
    )

    # Monthly budget remaining & safe daily spend
    start_utc, end_utc = _month_bounds_utc(target_month)
    budgets = db.scalars(
        select(MonthlyBudget).where(
            MonthlyBudget.user_id == current_user.id,
            MonthlyBudget.month_year == target_month,
        )
    ).all()
    total_budget_limit = sum((Decimal(b.limit_amount) for b in budgets), Decimal("0.00"))
    spent_month = Decimal(
        db.scalar(
            select(func.coalesce(func.sum(Transaction.amount + Transaction.admin_fee), 0)).where(
                Transaction.user_id == current_user.id,
                Transaction.type == "expense",
                Transaction.transaction_date >= start_utc,
                Transaction.transaction_date < end_utc,
            )
        )
        or 0
    )
    budget_remaining = max(Decimal("0.00"), total_budget_limit - spent_month)
    safe_daily_spend = (budget_remaining / Decimal(days_left)) if total_budget_limit > 0 else Decimal("0.00")

    # Active subscriptions monthly total
    subs = db.scalars(
        select(Subscription).where(
            Subscription.user_id == current_user.id, Subscription.is_active.is_(True)
        )
    ).all()
    monthly_subs = sum((monthly_equivalent(s.amount, s.billing_cycle) for s in subs), Decimal("0.00"))

    insights: list[dict[str, str]] = []
    if avg_weekly_exp > 0:
        if week_change_pct >= 15:
            insights.append(
                {
                    "tone": "warning",
                    "title": f"Pengeluaran minggu ini naik +{week_change_pct}%",
                    "detail": f"Rp{int(round(float(this_week_exp))):,}".replace(",", ".")
                    + f" dibanding rata-rata mingguan Rp{int(round(float(avg_weekly_exp))):,}".replace(",", "."),
                }
            )
        elif week_change_pct <= -10:
            insights.append(
                {
                    "tone": "positive",
                    "title": f"Pengeluaran minggu ini lebih hemat {abs(week_change_pct)}%",
                    "detail": "Pertahankan ritme pengeluaran minggu ini agar rasio tabungan naik.",
                }
            )
    if total_budget_limit > 0:
        insights.append(
            {
                "tone": "accent",
                "title": f"Sisa aman harian: Rp{int(round(float(safe_daily_spend))):,}".replace(",", ".") + "/hari",
                "detail": f"Sisa total budget Rp{int(round(float(budget_remaining))):,}".replace(",", ".")
                + f" untuk {days_left} hari tersisa.",
            }
        )
    if monthly_subs > 0:
        insights.append(
            {
                "tone": "neutral",
                "title": f"Beban langganan aktif: Rp{int(round(float(monthly_subs))):,}".replace(",", ".") + "/bulan",
                "detail": f"Dari {len(subs)} layanan aktif yang terdaftar.",
            }
        )

    return {
        "month_year": target_month,
        "this_week_expense": str(this_week_exp),
        "avg_weekly_expense": str(round(avg_weekly_exp, 2)),
        "week_change_percent": week_change_pct,
        "budget_remaining": str(budget_remaining),
        "days_left": days_left,
        "safe_daily_spend": str(round(safe_daily_spend, 2)),
        "monthly_subscriptions": str(monthly_subs),
        "insights": insights,
    }
