from datetime import UTC, datetime
from decimal import Decimal
from zoneinfo import ZoneInfo

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.orm import Session

from app.models.money import MoneyCategory, MonthlyBudget, Transaction, Wallet
from app.schemas.money_core import (
    BudgetStatusResponse,
    BudgetUpsert,
    CategoryExpenseItem,
    MonthlyCashflowItem,
    ReportsOverviewResponse,
    TransactionCreate,
    TransactionUpdate,
    WalletCreate,
)

JAKARTA_TZ = ZoneInfo("Asia/Jakarta")


def _month_bounds_utc(month_year: str) -> tuple[datetime, datetime]:
    year, month = map(int, month_year.split("-"))
    start_local = datetime(year, month, 1, 0, 0, 0, tzinfo=JAKARTA_TZ)
    if month == 12:
        end_local = datetime(year + 1, 1, 1, 0, 0, 0, tzinfo=JAKARTA_TZ)
    else:
        end_local = datetime(year, month + 1, 1, 0, 0, 0, tzinfo=JAKARTA_TZ)
    return start_local.astimezone(UTC), end_local.astimezone(UTC)


def create_wallet(db: Session, user_id: int, payload: WalletCreate) -> Wallet:
    wallet = Wallet(
        user_id=user_id,
        name=payload.name,
        type=payload.type,
        color=payload.color,
        icon=payload.icon,
    )
    db.add(wallet)
    db.flush()

    if payload.initial_balance > 0:
        saldo_awal_cat = db.scalar(
            select(MoneyCategory).where(
                MoneyCategory.user_id == user_id,
                MoneyCategory.name == "Saldo Awal",
                MoneyCategory.type == "income",
            )
        )
        db.add(
            Transaction(
                user_id=user_id,
                type="income",
                amount=payload.initial_balance,
                wallet_id=wallet.id,
                category_id=saldo_awal_cat.id if saldo_awal_cat else None,
                note="Saldo awal dompet",
            )
        )

    db.commit()
    db.refresh(wallet)
    return wallet


def create_transaction(db: Session, user_id: int, payload: TransactionCreate) -> Transaction:
    wallet = db.scalar(
        select(Wallet).where(Wallet.id == payload.wallet_id, Wallet.user_id == user_id)
    )
    if wallet is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Dompet tidak ditemukan")

    if payload.target_wallet_id is not None:
        target = db.scalar(
            select(Wallet).where(
                Wallet.id == payload.target_wallet_id, Wallet.user_id == user_id
            )
        )
        if target is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Dompet tujuan tidak ditemukan"
            )

    if payload.category_id is not None:
        cat = db.scalar(
            select(MoneyCategory).where(
                MoneyCategory.id == payload.category_id, MoneyCategory.user_id == user_id
            )
        )
        if cat is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Kategori tidak ditemukan"
            )

    tx = Transaction(
        user_id=user_id,
        type=payload.type,
        amount=payload.amount,
        admin_fee=payload.admin_fee,
        wallet_id=payload.wallet_id,
        target_wallet_id=payload.target_wallet_id,
        category_id=payload.category_id,
        is_recurring_salary=payload.is_recurring_salary,
        transaction_date=payload.transaction_date or datetime.now(UTC),
        note=payload.note,
        location_name=payload.location_name,
        latitude=payload.latitude,
        longitude=payload.longitude,
        receipt_image_url=payload.receipt_image_url,
    )
    db.add(tx)
    db.commit()
    db.refresh(tx)
    return tx


def update_transaction(
    db: Session, user_id: int, tx_id: int, payload: TransactionUpdate
) -> Transaction:
    tx = db.scalar(
        select(Transaction).where(Transaction.id == tx_id, Transaction.user_id == user_id)
    )
    if tx is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Transaksi tidak ditemukan")

    updates = payload.model_dump(exclude_unset=True)

    if "wallet_id" in updates and updates["wallet_id"] is not None:
        wallet = db.scalar(
            select(Wallet).where(Wallet.id == updates["wallet_id"], Wallet.user_id == user_id)
        )
        if wallet is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Dompet tidak ditemukan"
            )

    if "target_wallet_id" in updates and updates["target_wallet_id"] is not None:
        target = db.scalar(
            select(Wallet).where(
                Wallet.id == updates["target_wallet_id"], Wallet.user_id == user_id
            )
        )
        if target is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Dompet tujuan tidak ditemukan"
            )

    if "category_id" in updates and updates["category_id"] is not None:
        cat = db.scalar(
            select(MoneyCategory).where(
                MoneyCategory.id == updates["category_id"], MoneyCategory.user_id == user_id
            )
        )
        if cat is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Kategori tidak ditemukan"
            )

    for field, value in updates.items():
        setattr(tx, field, value)

    if tx.type == "transfer":
        if tx.target_wallet_id is None or tx.target_wallet_id == tx.wallet_id:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Transfer memerlukan target_wallet_id yang berbeda",
            )
    else:
        tx.target_wallet_id = None

    db.commit()
    db.refresh(tx)
    return tx


def upsert_budget(db: Session, user_id: int, payload: BudgetUpsert) -> MonthlyBudget:
    category = db.scalar(
        select(MoneyCategory).where(
            MoneyCategory.id == payload.category_id, MoneyCategory.user_id == user_id
        )
    )
    if category is None or category.type != "expense":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Kategori pengeluaran tidak valid",
        )

    stmt = (
        pg_insert(MonthlyBudget)
        .values(
            user_id=user_id,
            category_id=payload.category_id,
            month_year=payload.month_year,
            limit_amount=payload.limit_amount,
            rollover_enabled=payload.rollover_enabled,
        )
        .on_conflict_do_update(
            constraint="uq_monthly_budgets_user_cat_month",
            set_={
                "limit_amount": payload.limit_amount,
                "rollover_enabled": payload.rollover_enabled,
            },
        )
        .returning(MonthlyBudget.id)
    )
    budget_id = db.scalar(stmt)
    db.commit()
    budget = db.get(MonthlyBudget, budget_id)
    assert budget is not None
    return budget


def list_budgets_status(
    db: Session, user_id: int, month_year: str
) -> list[BudgetStatusResponse]:
    start_utc, end_utc = _month_bounds_utc(month_year)

    budgets = db.scalars(
        select(MonthlyBudget).where(
            MonthlyBudget.user_id == user_id, MonthlyBudget.month_year == month_year
        )
    ).all()
    if not budgets:
        return []

    categories = {
        c.id: c
        for c in db.scalars(select(MoneyCategory).where(MoneyCategory.user_id == user_id)).all()
    }

    spent_rows = db.execute(
        select(
            Transaction.category_id,
            func.coalesce(func.sum(Transaction.amount + Transaction.admin_fee), 0),
        )
        .where(
            Transaction.user_id == user_id,
            Transaction.type == "expense",
            Transaction.transaction_date >= start_utc,
            Transaction.transaction_date < end_utc,
        )
        .group_by(Transaction.category_id)
    ).all()
    spent_map = {row[0]: Decimal(row[1]) for row in spent_rows}

    # Optional previous-month rollover lookup
    b_year, b_mon = map(int, month_year.split("-"))
    prev_my = f"{b_year - 1:04d}-12" if b_mon == 1 else f"{b_year:04d}-{b_mon - 1:02d}"
    prev_budgets = {
        pb.category_id: Decimal(pb.limit_amount)
        for pb in db.scalars(
            select(MonthlyBudget).where(
                MonthlyBudget.user_id == user_id, MonthlyBudget.month_year == prev_my
            )
        ).all()
    }
    prev_spent_map: dict[int | None, Decimal] = {}
    if any(b.rollover_enabled for b in budgets):
        p_start, p_end = _month_bounds_utc(prev_my)
        p_rows = db.execute(
            select(
                Transaction.category_id,
                func.coalesce(func.sum(Transaction.amount + Transaction.admin_fee), 0),
            )
            .where(
                Transaction.user_id == user_id,
                Transaction.type == "expense",
                Transaction.transaction_date >= p_start,
                Transaction.transaction_date < p_end,
            )
            .group_by(Transaction.category_id)
        ).all()
        prev_spent_map = {row[0]: Decimal(row[1]) for row in p_rows}

    results: list[BudgetStatusResponse] = []
    for b in budgets:
        cat = categories.get(b.category_id)
        spent = spent_map.get(b.category_id, Decimal("0.00"))
        rollover_amt = Decimal("0.00")
        if b.rollover_enabled and b.category_id in prev_budgets:
            prev_rem = prev_budgets[b.category_id] - prev_spent_map.get(
                b.category_id, Decimal("0.00")
            )
            rollover_amt = max(Decimal("0.00"), prev_rem)
        effective_limit = Decimal(b.limit_amount) + rollover_amt
        remaining = effective_limit - spent
        pct = float((spent / effective_limit) * Decimal("100")) if effective_limit > 0 else 0.0
        if pct > 100:
            status_str = "overbudget"
        elif pct >= 80:
            status_str = "warning"
        else:
            status_str = "safe"

        results.append(
            BudgetStatusResponse(
                id=b.id,
                category_id=b.category_id,
                category_name=cat.name if cat else "Unknown",
                category_color=cat.color if cat else "#64748b",
                month_year=b.month_year,
                limit_amount=b.limit_amount,
                rollover_enabled=b.rollover_enabled,
                rollover_amount=rollover_amt,
                effective_limit=effective_limit,
                spent_amount=spent,
                remaining_amount=remaining,
                percent=round(pct, 1),
                status=status_str,
            )
        )
    return results


def get_reports_overview(
    db: Session, user_id: int, months: int = 6
) -> ReportsOverviewResponse:
    now_jkt = datetime.now(JAKARTA_TZ)
    current_month = f"{now_jkt.year:04d}-{now_jkt.month:02d}"
    start_utc, end_utc = _month_bounds_utc(current_month)

    categories = {
        c.id: c
        for c in db.scalars(select(MoneyCategory).where(MoneyCategory.user_id == user_id)).all()
    }
    cat_rows = db.execute(
        select(
            Transaction.category_id,
            func.coalesce(func.sum(Transaction.amount + Transaction.admin_fee), 0),
        )
        .where(
            Transaction.user_id == user_id,
            Transaction.type == "expense",
            Transaction.transaction_date >= start_utc,
            Transaction.transaction_date < end_utc,
        )
        .group_by(Transaction.category_id)
    ).all()

    expense_by_category: list[CategoryExpenseItem] = []
    for cat_id, total in cat_rows:
        cat = categories.get(cat_id) if cat_id is not None else None
        expense_by_category.append(
            CategoryExpenseItem(
                category_id=cat_id,
                category_name=cat.name if cat else "Tanpa Kategori",
                color=(cat.color if cat and cat.color else "#6366f1"),
                total=Decimal(total),
            )
        )
    expense_by_category.sort(key=lambda x: x.total, reverse=True)

    monthly_cashflow: list[MonthlyCashflowItem] = []
    for offset in range(months - 1, -1, -1):
        total_months = now_jkt.year * 12 + (now_jkt.month - 1) - offset
        y = total_months // 12
        m = (total_months % 12) + 1
        my = f"{y:04d}-{m:02d}"
        m_start, m_end = _month_bounds_utc(my)

        inc = db.scalar(
            select(func.coalesce(func.sum(Transaction.amount), 0)).where(
                Transaction.user_id == user_id,
                Transaction.type == "income",
                Transaction.transaction_date >= m_start,
                Transaction.transaction_date < m_end,
            )
        ) or Decimal("0")

        exp = db.scalar(
            select(func.coalesce(func.sum(Transaction.amount + Transaction.admin_fee), 0)).where(
                Transaction.user_id == user_id,
                Transaction.type == "expense",
                Transaction.transaction_date >= m_start,
                Transaction.transaction_date < m_end,
            )
        ) or Decimal("0")

        inc_dec = Decimal(inc)
        exp_dec = Decimal(exp)
        sr = float(((inc_dec - exp_dec) / inc_dec) * Decimal("100")) if inc_dec > 0 else 0.0
        monthly_cashflow.append(
            MonthlyCashflowItem(
                month_year=my,
                income=inc_dec,
                expense=exp_dec,
                savings_rate_percent=round(sr, 1),
            )
        )

    return ReportsOverviewResponse(
        month_year=current_month,
        expense_by_category=expense_by_category,
        monthly_cashflow=monthly_cashflow,
    )
