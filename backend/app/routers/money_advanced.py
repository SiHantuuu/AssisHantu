from datetime import datetime
from decimal import ROUND_HALF_UP, Decimal
from typing import Annotated
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.money import Debt, FixedInvestment, MoneyCategory, SavingGoal, SplitBill, Subscription, Wallet
from app.models.system import User
from app.schemas.money_advanced import (
    DebtCreate,
    DebtPayRequest,
    DebtResponse,
    FixedInvestmentCreate,
    FixedInvestmentResponse,
    FixedInvestmentUpdate,
    ReceiptScanResponse,
    SavingGoalContribute,
    SavingGoalCreate,
    SavingGoalResponse,
    SavingGoalUpdate,
    SmartPlanRequest,
    SmartPlanResponse,
    SplitBillCreate,
    SplitBillResponse,
    SubscriptionCreate,
    SubscriptionPayRequest,
    SubscriptionsListResponse,
    SubscriptionUpdate,
    SubscriptionResponse,
)
from app.services import money_advanced as svc

router = APIRouter(tags=["money-advanced"], dependencies=[Depends(get_current_user)])


def _goal_to_response(g: SavingGoal) -> SavingGoalResponse:
    pct = float((g.current_amount / g.target_amount) * Decimal("100")) if g.target_amount > 0 else 0.0
    return SavingGoalResponse(
        id=g.id,
        name=g.name,
        target_amount=g.target_amount,
        current_amount=g.current_amount,
        deadline=g.deadline,
        status=g.status,
        progress_percent=round(min(100.0, pct), 1),
        created_at=g.created_at,
    )


JAKARTA_TZ = ZoneInfo("Asia/Jakarta")


def compute_fixed_investment_metrics(inv: FixedInvestment, today=None) -> dict[str, Decimal | int | None]:
    ref_today = today or datetime.now(JAKARTA_TZ).date()
    principal = Decimal(inv.principal_amount)
    yield_pct = Decimal(inv.annual_yield_percent or 0)
    tax_pct = Decimal(getattr(inv, "tax_fee_percent", 0) or 0)
    admin_monthly = Decimal(getattr(inv, "admin_fee_monthly", 0) or 0)

    gross_annual = (principal * (yield_pct / Decimal("100"))).quantize(
        Decimal("0.01"), rounding=ROUND_HALF_UP
    )
    gross_monthly = (gross_annual / Decimal("12")).quantize(
        Decimal("0.01"), rounding=ROUND_HALF_UP
    )

    tax_annual = (gross_annual * (tax_pct / Decimal("100"))).quantize(
        Decimal("0.01"), rounding=ROUND_HALF_UP
    )
    admin_annual = (admin_monthly * Decimal("12")).quantize(
        Decimal("0.01"), rounding=ROUND_HALF_UP
    )
    net_annual = max(Decimal("0.00"), gross_annual - tax_annual - admin_annual).quantize(
        Decimal("0.01"), rounding=ROUND_HALF_UP
    )
    net_monthly = (net_annual / Decimal("12")).quantize(
        Decimal("0.01"), rounding=ROUND_HALF_UP
    )
    monthly_fee_deduction = max(Decimal("0.00"), gross_monthly - net_monthly).quantize(
        Decimal("0.01"), rounding=ROUND_HALF_UP
    )
    net_yield_pct = (
        ((net_annual / principal) * Decimal("100")).quantize(
            Decimal("0.001"), rounding=ROUND_HALF_UP
        )
        if principal > 0
        else Decimal("0.000")
    )

    effective_end = (
        min(ref_today, inv.maturity_date) if inv.maturity_date is not None else ref_today
    )
    days_held = max(0, (effective_end - inv.start_date).days)
    accrued_net = (
        (net_annual * Decimal(days_held) / Decimal("365")).quantize(
            Decimal("0.01"), rounding=ROUND_HALF_UP
        )
        if days_held > 0 and net_annual > 0
        else Decimal("0.00")
    )
    current_value = (principal + accrued_net).quantize(
        Decimal("0.01"), rounding=ROUND_HALF_UP
    )

    maturity_value: Decimal | None = None
    if inv.maturity_date is not None and inv.maturity_date >= inv.start_date:
        total_days = (inv.maturity_date - inv.start_date).days
        mat_return = (
            (net_annual * Decimal(total_days) / Decimal("365")).quantize(
                Decimal("0.01"), rounding=ROUND_HALF_UP
            )
            if total_days > 0 and net_annual > 0
            else Decimal("0.00")
        )
        maturity_value = (principal + mat_return).quantize(
            Decimal("0.01"), rounding=ROUND_HALF_UP
        )

    return {
        "tax_fee_percent": tax_pct,
        "admin_fee_monthly": admin_monthly,
        "net_yield_percent": net_yield_pct,
        "gross_monthly_return": gross_monthly,
        "monthly_fee_deduction": monthly_fee_deduction,
        "estimated_monthly_return": net_monthly,
        "estimated_annual_return": net_annual,
        "days_held": days_held,
        "accrued_net_return": accrued_net,
        "current_value": current_value,
        "maturity_value": maturity_value,
    }


def _fixed_to_response(inv: FixedInvestment) -> FixedInvestmentResponse:
    m = compute_fixed_investment_metrics(inv)
    return FixedInvestmentResponse(
        id=inv.id,
        name=inv.name,
        asset_type=inv.asset_type,
        principal_amount=inv.principal_amount,
        annual_yield_percent=inv.annual_yield_percent,
        tax_fee_percent=m["tax_fee_percent"],  # type: ignore[arg-type]
        admin_fee_monthly=m["admin_fee_monthly"],  # type: ignore[arg-type]
        net_yield_percent=m["net_yield_percent"],  # type: ignore[arg-type]
        start_date=inv.start_date,
        maturity_date=inv.maturity_date,
        notes=inv.notes,
        gross_monthly_return=m["gross_monthly_return"],  # type: ignore[arg-type]
        monthly_fee_deduction=m["monthly_fee_deduction"],  # type: ignore[arg-type]
        estimated_monthly_return=m["estimated_monthly_return"],  # type: ignore[arg-type]
        estimated_annual_return=m["estimated_annual_return"],  # type: ignore[arg-type]
        days_held=m["days_held"],  # type: ignore[arg-type]
        accrued_net_return=m["accrued_net_return"],  # type: ignore[arg-type]
        current_value=m["current_value"],  # type: ignore[arg-type]
        maturity_value=m["maturity_value"],  # type: ignore[arg-type]
        created_at=inv.created_at,
    )


# --- Subscriptions ---
@router.get("/subscriptions", response_model=SubscriptionsListResponse)
def list_subscriptions(
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> SubscriptionsListResponse:
    items = list(
        db.scalars(
            select(Subscription)
            .where(Subscription.user_id == current_user.id)
            .order_by(Subscription.next_billing_date.asc())
        ).all()
    )
    monthly_total = sum(
        (svc.monthly_equivalent(s.amount, s.billing_cycle) for s in items if s.is_active),
        Decimal("0.00"),
    )
    yearly_total = (monthly_total * Decimal("12")).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    return SubscriptionsListResponse(
        items=[SubscriptionResponse.model_validate(i) for i in items],
        monthly_equivalent_total=monthly_total,
        yearly_equivalent_total=yearly_total,
    )


def _validate_subscription_refs(
    db: Session, user_id: int, wallet_id: int | None, category_id: int | None
) -> None:
    if wallet_id is not None:
        wallet = db.scalar(select(Wallet).where(Wallet.id == wallet_id, Wallet.user_id == user_id))
        if wallet is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Dompet tidak ditemukan")
    if category_id is not None:
        cat = db.scalar(
            select(MoneyCategory).where(
                MoneyCategory.id == category_id, MoneyCategory.user_id == user_id
            )
        )
        if cat is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Kategori tidak ditemukan")


@router.post("/subscriptions", response_model=SubscriptionResponse, status_code=status.HTTP_201_CREATED)
def create_subscription(
    payload: SubscriptionCreate,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> Subscription:
    _validate_subscription_refs(db, current_user.id, payload.wallet_id, payload.category_id)
    sub = Subscription(**payload.model_dump(), user_id=current_user.id)
    db.add(sub)
    db.commit()
    db.refresh(sub)
    return sub


@router.patch("/subscriptions/{sub_id}", response_model=SubscriptionResponse)
def update_subscription(
    sub_id: int,
    payload: SubscriptionUpdate,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> Subscription:
    sub = db.scalar(select(Subscription).where(Subscription.id == sub_id, Subscription.user_id == current_user.id))
    if sub is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Langganan tidak ditemukan")
    updates = payload.model_dump(exclude_unset=True)
    _validate_subscription_refs(
        db,
        current_user.id,
        updates.get("wallet_id") if "wallet_id" in updates else None,
        updates.get("category_id") if "category_id" in updates else None,
    )
    for k, v in updates.items():
        setattr(sub, k, v)
    db.commit()
    db.refresh(sub)
    return sub


@router.post("/subscriptions/{sub_id}/pay", response_model=SubscriptionResponse)
def pay_subscription(
    sub_id: int,
    payload: SubscriptionPayRequest,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> Subscription:
    return svc.pay_subscription(db, current_user.id, sub_id, payload)


@router.delete("/subscriptions/{sub_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_subscription(
    sub_id: int,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> None:
    sub = db.scalar(select(Subscription).where(Subscription.id == sub_id, Subscription.user_id == current_user.id))
    if sub is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Langganan tidak ditemukan")
    db.delete(sub)
    db.commit()


# --- Saving Goals & Smart Planner ---
@router.get("/saving-goals", response_model=list[SavingGoalResponse])
def list_saving_goals(
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> list[SavingGoalResponse]:
    goals = db.scalars(
        select(SavingGoal).where(SavingGoal.user_id == current_user.id).order_by(SavingGoal.deadline.asc())
    ).all()
    return [_goal_to_response(g) for g in goals]


@router.post("/saving-goals", response_model=SavingGoalResponse, status_code=status.HTTP_201_CREATED)
def create_saving_goal(
    payload: SavingGoalCreate,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> SavingGoalResponse:
    goal = SavingGoal(**payload.model_dump(), user_id=current_user.id)
    if goal.current_amount >= goal.target_amount:
        goal.status = "achieved"
    db.add(goal)
    db.commit()
    db.refresh(goal)
    return _goal_to_response(goal)


@router.patch("/saving-goals/{goal_id}", response_model=SavingGoalResponse)
def update_saving_goal(
    goal_id: int,
    payload: SavingGoalUpdate,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> SavingGoalResponse:
    goal = db.scalar(select(SavingGoal).where(SavingGoal.id == goal_id, SavingGoal.user_id == current_user.id))
    if goal is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Target tidak ditemukan")
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(goal, k, v)
    if goal.current_amount >= goal.target_amount and payload.status is None:
        goal.status = "achieved"
    elif goal.current_amount < goal.target_amount and goal.status == "achieved" and payload.status is None:
        goal.status = "active"
    db.commit()
    db.refresh(goal)
    return _goal_to_response(goal)


@router.post("/saving-goals/{goal_id}/contribute", response_model=SavingGoalResponse)
def contribute_goal(
    goal_id: int,
    payload: SavingGoalContribute,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> SavingGoalResponse:
    goal = svc.contribute_saving_goal(db, current_user.id, goal_id, payload)
    return _goal_to_response(goal)


@router.delete("/saving-goals/{goal_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_saving_goal(
    goal_id: int,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> None:
    goal = db.scalar(select(SavingGoal).where(SavingGoal.id == goal_id, SavingGoal.user_id == current_user.id))
    if goal is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Target tidak ditemukan")
    db.delete(goal)
    db.commit()


@router.post("/saving-goals/smart-plan", response_model=SmartPlanResponse)
def smart_plan(
    payload: SmartPlanRequest,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> SmartPlanResponse:
    return svc.compute_smart_plan(db, current_user.id, payload)


# --- Split Bills & Debts ---
@router.get("/split-bills", response_model=list[SplitBillResponse])
def list_split_bills(
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> list[SplitBill]:
    return list(
        db.scalars(
            select(SplitBill)
            .where(SplitBill.user_id == current_user.id)
            .options(selectinload(SplitBill.items))
            .order_by(SplitBill.bill_date.desc(), SplitBill.id.desc())
        ).all()
    )


@router.post("/split-bills", response_model=SplitBillResponse, status_code=status.HTTP_201_CREATED)
def create_split_bill(
    payload: SplitBillCreate,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> SplitBill:
    sb = svc.create_split_bill(db, current_user.id, payload)
    return db.scalars(
        select(SplitBill).options(selectinload(SplitBill.items)).where(SplitBill.id == sb.id)
    ).one()


@router.delete("/split-bills/{sb_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_split_bill(
    sb_id: int,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> None:
    svc.delete_split_bill(db, current_user.id, sb_id)


@router.get("/debts", response_model=list[DebtResponse])
def list_debts(
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
    type: str | None = Query(default=None, pattern=r"^(receivable|payable)$"),
    status_filter: str | None = Query(default=None, alias="status", pattern=r"^(unpaid|partial|paid)$"),
) -> list[Debt]:
    stmt = select(Debt).where(Debt.user_id == current_user.id).order_by(Debt.created_at.desc(), Debt.id.desc())
    if type:
        stmt = stmt.where(Debt.type == type)
    if status_filter:
        stmt = stmt.where(Debt.status == status_filter)
    return list(db.scalars(stmt).all())


@router.post("/debts", response_model=DebtResponse, status_code=status.HTTP_201_CREATED)
def create_debt(
    payload: DebtCreate,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> Debt:
    debt = Debt(**payload.model_dump(), user_id=current_user.id)
    db.add(debt)
    db.commit()
    db.refresh(debt)
    return debt


@router.post("/debts/{debt_id}/pay", response_model=DebtResponse)
def pay_debt(
    debt_id: int,
    payload: DebtPayRequest,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> Debt:
    return svc.pay_debt(db, current_user.id, debt_id, payload)


@router.delete("/debts/{debt_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_debt(
    debt_id: int,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> None:
    debt = db.scalar(select(Debt).where(Debt.id == debt_id, Debt.user_id == current_user.id))
    if debt is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Catatan tidak ditemukan")
    db.delete(debt)
    db.commit()


# --- Fixed Investments ---
@router.get("/fixed-investments", response_model=list[FixedInvestmentResponse])
def list_fixed_investments(
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> list[FixedInvestmentResponse]:
    items = db.scalars(
        select(FixedInvestment)
        .where(FixedInvestment.user_id == current_user.id)
        .order_by(FixedInvestment.start_date.desc())
    ).all()
    return [_fixed_to_response(i) for i in items]


@router.post("/fixed-investments", response_model=FixedInvestmentResponse, status_code=status.HTTP_201_CREATED)
def create_fixed_investment(
    payload: FixedInvestmentCreate,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> FixedInvestmentResponse:
    inv = FixedInvestment(**payload.model_dump(), user_id=current_user.id)
    db.add(inv)
    db.commit()
    db.refresh(inv)
    return _fixed_to_response(inv)


@router.patch("/fixed-investments/{inv_id}", response_model=FixedInvestmentResponse)
def update_fixed_investment(
    inv_id: int,
    payload: FixedInvestmentUpdate,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> FixedInvestmentResponse:
    inv = db.scalar(
        select(FixedInvestment).where(FixedInvestment.id == inv_id, FixedInvestment.user_id == current_user.id)
    )
    if inv is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Investasi tidak ditemukan")
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(inv, k, v)
    db.commit()
    db.refresh(inv)
    return _fixed_to_response(inv)


@router.delete("/fixed-investments/{inv_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_fixed_investment(
    inv_id: int,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> None:
    inv = db.scalar(
        select(FixedInvestment).where(FixedInvestment.id == inv_id, FixedInvestment.user_id == current_user.id)
    )
    if inv is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Investasi tidak ditemukan")
    db.delete(inv)
    db.commit()


# --- Receipt Scan OCR ---
@router.post("/receipts/scan", response_model=ReceiptScanResponse)
async def scan_receipt(
    current_user: Annotated[User, Depends(get_current_user)],
    file: UploadFile = File(...),
) -> ReceiptScanResponse:
    return await svc.scan_receipt_image(file, current_user.id)
