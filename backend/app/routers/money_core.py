from datetime import UTC, datetime, time, timedelta
from decimal import Decimal
from typing import Annotated, Literal
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.money import MoneyCategory, MonthlyBudget, Transaction, Wallet
from app.models.system import User
from app.schemas.money_core import (
    BudgetStatusResponse,
    BudgetUpsert,
    CategoryCreate,
    CategoryResponse,
    ReportsOverviewResponse,
    TransactionCreate,
    TransactionListResponse,
    TransactionResponse,
    TransactionUpdate,
    WalletCreate,
    WalletResponse,
    WalletsSummaryResponse,
    WalletUpdate,
)
from app.services import money_core as svc
from app.services.net_worth import list_net_worth_history

router = APIRouter(tags=["money-core"])


# --- Wallets ---
@router.get("/wallets", response_model=WalletsSummaryResponse)
def list_wallets(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
    period: Literal["monthly", "daily"] = Query(default="monthly"),
) -> WalletsSummaryResponse:
    items = db.scalars(
        select(Wallet).where(Wallet.user_id == current_user.id).order_by(Wallet.id.asc())
    ).all()
    now_jkt = datetime.now(ZoneInfo("Asia/Jakarta"))
    if period == "daily":
        today_jkt = now_jkt.date()
        start_local = datetime.combine(today_jkt, time.min, tzinfo=ZoneInfo("Asia/Jakarta"))
        end_local = start_local + timedelta(days=1)
        start_utc, end_utc = start_local.astimezone(UTC), end_local.astimezone(UTC)
    else:
        month_year = f"{now_jkt.year:04d}-{now_jkt.month:02d}"
        start_utc, end_utc = svc._month_bounds_utc(month_year)

    agg_rows = db.execute(
        select(
            Transaction.wallet_id,
            Transaction.type,
            func.coalesce(func.sum(Transaction.amount + Transaction.admin_fee), 0),
        )
        .where(
            Transaction.user_id == current_user.id,
            Transaction.type.in_(["income", "expense"]),
            Transaction.transaction_date >= start_utc,
            Transaction.transaction_date < end_utc,
        )
        .group_by(Transaction.wallet_id, Transaction.type)
    ).all()

    inc_map: dict[int, Decimal] = {}
    exp_map: dict[int, Decimal] = {}
    for w_id, tx_type, total_amt in agg_rows:
        if tx_type == "income":
            inc_map[w_id] = Decimal(total_amt)
        elif tx_type == "expense":
            exp_map[w_id] = Decimal(total_amt)

    resp_items = [
        WalletResponse(
            id=w.id,
            name=w.name,
            type=w.type,
            balance=w.balance,
            color=w.color,
            icon=w.icon,
            monthly_income=inc_map.get(w.id, Decimal("0.00")),
            monthly_expense=exp_map.get(w.id, Decimal("0.00")),
            created_at=w.created_at,
        )
        for w in items
    ]
    total = sum((w.balance for w in items), Decimal("0.00"))
    total_inc = sum(inc_map.values(), Decimal("0.00"))
    total_exp = sum(exp_map.values(), Decimal("0.00"))
    return WalletsSummaryResponse(
        items=resp_items,
        total_balance=total,
        total_monthly_income=total_inc,
        total_monthly_expense=total_exp,
    )


@router.post("/wallets", response_model=WalletResponse, status_code=status.HTTP_201_CREATED)
def create_wallet(
    payload: WalletCreate,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> WalletResponse:
    return svc.create_wallet(db, current_user.id, payload)


@router.patch("/wallets/{wallet_id}", response_model=WalletResponse)
def update_wallet(
    wallet_id: int,
    payload: WalletUpdate,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> WalletResponse:
    wallet = db.scalar(
        select(Wallet).where(Wallet.id == wallet_id, Wallet.user_id == current_user.id)
    )
    if wallet is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Dompet tidak ditemukan")
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(wallet, field, value)
    db.commit()
    db.refresh(wallet)
    return wallet


@router.delete("/wallets/{wallet_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_wallet(
    wallet_id: int,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> None:
    wallet = db.scalar(
        select(Wallet).where(Wallet.id == wallet_id, Wallet.user_id == current_user.id)
    )
    if wallet is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Dompet tidak ditemukan")
    try:
        db.delete(wallet)
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Dompet tidak bisa dihapus karena masih memiliki transaksi",
        ) from exc


# --- Categories ---
@router.get("/categories", response_model=list[CategoryResponse])
def list_categories(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
    type: str | None = Query(default=None, pattern=r"^(income|expense)$"),
) -> list[MoneyCategory]:
    stmt = (
        select(MoneyCategory)
        .where(MoneyCategory.user_id == current_user.id)
        .order_by(MoneyCategory.type.asc(), MoneyCategory.id.asc())
    )
    if type is not None:
        stmt = stmt.where(MoneyCategory.type == type)
    return list(db.scalars(stmt).all())


@router.post("/categories", response_model=CategoryResponse, status_code=status.HTTP_201_CREATED)
def create_category(
    payload: CategoryCreate,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> MoneyCategory:
    cat = MoneyCategory(user_id=current_user.id, **payload.model_dump())
    db.add(cat)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT, detail="Kategori sudah ada"
        ) from exc
    db.refresh(cat)
    return cat


@router.delete("/categories/{category_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_category(
    category_id: int,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> None:
    cat = db.scalar(
        select(MoneyCategory).where(
            MoneyCategory.id == category_id, MoneyCategory.user_id == current_user.id
        )
    )
    if cat is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Kategori tidak ditemukan")
    db.delete(cat)
    db.commit()


# --- Transactions ---
@router.get("/transactions", response_model=TransactionListResponse)
def list_transactions(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
    month: str | None = Query(default=None, pattern=r"^\d{4}-\d{2}$"),
    type: str | None = Query(default=None, pattern=r"^(income|expense|transfer)$"),
    wallet_id: int | None = None,
    category_id: int | None = None,
    search: str | None = None,
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
) -> TransactionListResponse:
    stmt = select(Transaction).where(Transaction.user_id == current_user.id)
    count_stmt = (
        select(func.count())
        .select_from(Transaction)
        .where(Transaction.user_id == current_user.id)
    )

    if month:
        start_utc, end_utc = svc._month_bounds_utc(month)
        stmt = stmt.where(
            Transaction.transaction_date >= start_utc,
            Transaction.transaction_date < end_utc,
        )
        count_stmt = count_stmt.where(
            Transaction.transaction_date >= start_utc,
            Transaction.transaction_date < end_utc,
        )
    if type:
        stmt = stmt.where(Transaction.type == type)
        count_stmt = count_stmt.where(Transaction.type == type)
    if wallet_id is not None:
        cond = (Transaction.wallet_id == wallet_id) | (Transaction.target_wallet_id == wallet_id)
        stmt = stmt.where(cond)
        count_stmt = count_stmt.where(cond)
    if category_id is not None:
        stmt = stmt.where(Transaction.category_id == category_id)
        count_stmt = count_stmt.where(Transaction.category_id == category_id)
    if search:
        pattern = f"%{search.strip()}%"
        cond = Transaction.note.ilike(pattern) | Transaction.location_name.ilike(pattern)
        stmt = stmt.where(cond)
        count_stmt = count_stmt.where(cond)

    total = db.scalar(count_stmt) or 0
    items = list(
        db.scalars(
            stmt.order_by(Transaction.transaction_date.desc(), Transaction.id.desc())
            .limit(limit)
            .offset(offset)
        ).all()
    )
    return TransactionListResponse(items=items, total=total, limit=limit, offset=offset)


@router.post("/transactions", response_model=TransactionResponse, status_code=status.HTTP_201_CREATED)
def create_transaction(
    payload: TransactionCreate,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> Transaction:
    return svc.create_transaction(db, current_user.id, payload)


@router.patch("/transactions/{tx_id}", response_model=TransactionResponse)
def update_transaction(
    tx_id: int,
    payload: TransactionUpdate,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> Transaction:
    return svc.update_transaction(db, current_user.id, tx_id, payload)


@router.delete("/transactions/{tx_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_transaction(
    tx_id: int,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> None:
    tx = db.scalar(
        select(Transaction).where(Transaction.id == tx_id, Transaction.user_id == current_user.id)
    )
    if tx is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Transaksi tidak ditemukan"
        )
    db.delete(tx)
    db.commit()


# --- Budgets ---
@router.get("/budgets", response_model=list[BudgetStatusResponse])
def list_budgets(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
    month: str = Query(pattern=r"^\d{4}-\d{2}$"),
) -> list[BudgetStatusResponse]:
    return svc.list_budgets_status(db, current_user.id, month)


@router.put("/budgets", response_model=BudgetStatusResponse)
def upsert_budget(
    payload: BudgetUpsert,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> BudgetStatusResponse:
    svc.upsert_budget(db, current_user.id, payload)
    statuses = svc.list_budgets_status(db, current_user.id, payload.month_year)
    for item in statuses:
        if item.category_id == payload.category_id:
            return item
    raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Budget error")


@router.delete("/budgets/{budget_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_budget(
    budget_id: int,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> None:
    budget = db.scalar(
        select(MonthlyBudget).where(
            MonthlyBudget.id == budget_id, MonthlyBudget.user_id == current_user.id
        )
    )
    if budget is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Budget tidak ditemukan")
    db.delete(budget)
    db.commit()


# --- Reports ---
@router.get("/reports/overview", response_model=ReportsOverviewResponse)
def reports_overview(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
    months: int = Query(default=6, ge=1, le=24),
) -> ReportsOverviewResponse:
    return svc.get_reports_overview(db, current_user.id, months)


@router.get("/reports/net-worth-history")
def net_worth_history(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
    range_key: Literal["3m", "1y", "all"] = Query(default="3m", alias="range"),
) -> dict[str, object]:
    items = list_net_worth_history(db, current_user.id, range_key=range_key)
    return {"range": range_key, "items": items}
