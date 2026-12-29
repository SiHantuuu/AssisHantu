from datetime import date, datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


# --- Subscriptions ---
class SubscriptionCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    amount: Decimal = Field(gt=0)
    billing_cycle: Literal["weekly", "monthly", "yearly"]
    next_billing_date: date
    wallet_id: int | None = None
    category_id: int | None = None
    is_active: bool = True
    auto_record_expense: bool = True
    reminder_days_before: int = Field(default=5, ge=0, le=30)


class SubscriptionUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    amount: Decimal | None = Field(default=None, gt=0)
    billing_cycle: Literal["weekly", "monthly", "yearly"] | None = None
    next_billing_date: date | None = None
    wallet_id: int | None = None
    category_id: int | None = None
    is_active: bool | None = None
    auto_record_expense: bool | None = None
    reminder_days_before: int | None = Field(default=None, ge=0, le=30)


class SubscriptionPayRequest(BaseModel):
    wallet_id: int
    amount: Decimal | None = Field(default=None, gt=0)
    note: str | None = None
    advance_billing_date: bool = True


class SubscriptionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    amount: Decimal
    billing_cycle: str
    next_billing_date: date
    wallet_id: int | None
    category_id: int | None
    is_active: bool
    auto_record_expense: bool
    reminder_days_before: int
    created_at: datetime


class SubscriptionsListResponse(BaseModel):
    items: list[SubscriptionResponse]
    monthly_equivalent_total: Decimal
    yearly_equivalent_total: Decimal


# --- Saving Goals & Smart Planner ---
class SavingGoalCreate(BaseModel):
    name: str = Field(min_length=1, max_length=150)
    target_amount: Decimal = Field(gt=0)
    current_amount: Decimal = Field(default=Decimal("0"), ge=0)
    deadline: date


class SavingGoalUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=150)
    target_amount: Decimal | None = Field(default=None, gt=0)
    current_amount: Decimal | None = Field(default=None, ge=0)
    deadline: date | None = None
    status: Literal["active", "achieved", "paused"] | None = None


class SavingGoalContribute(BaseModel):
    amount: Decimal = Field(gt=0)
    wallet_id: int | None = None


class SavingGoalResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    target_amount: Decimal
    current_amount: Decimal
    deadline: date
    status: str
    progress_percent: float = 0.0
    created_at: datetime


class SmartPlanRequest(BaseModel):
    target_amount: Decimal = Field(gt=0)
    current_amount: Decimal = Field(default=Decimal("0"), ge=0)
    deadline: date


class SmartPlanResponse(BaseModel):
    remaining_amount: Decimal
    months_left: int
    required_monthly: Decimal
    avg_monthly_income: Decimal
    avg_monthly_expense: Decimal
    monthly_subscriptions: Decimal
    estimated_monthly_surplus: Decimal
    feasibility: Literal["feasible", "tight", "unrealistic"]
    recommended_monthly_saving: Decimal
    suggested_months: int | None
    suggested_deadline: date | None
    summary: str


# --- Split Bills & Debts ---
class SplitBillItemInput(BaseModel):
    item_name: str = Field(min_length=1, max_length=150)
    price: Decimal = Field(ge=0)
    assigned_to: str = Field(min_length=1, max_length=100)


class SplitBillCreate(BaseModel):
    title: str = Field(min_length=1, max_length=150)
    tax_and_fee: Decimal = Field(default=Decimal("0"), ge=0)
    paid_by_wallet_id: int | None = None
    bill_date: date | None = None
    items: list[SplitBillItemInput] = Field(min_length=1)


class SplitBillItemResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    item_name: str
    price: Decimal
    assigned_to: str


class SplitBillResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    total_amount: Decimal
    tax_and_fee: Decimal
    paid_by_wallet_id: int | None
    transaction_id: int | None
    bill_date: date
    created_at: datetime
    items: list[SplitBillItemResponse]


class DebtCreate(BaseModel):
    type: Literal["receivable", "payable"]
    person_name: str = Field(min_length=1, max_length=100)
    amount: Decimal = Field(gt=0)
    due_date: date | None = None
    note: str | None = None


class DebtPayRequest(BaseModel):
    amount: Decimal = Field(gt=0)
    wallet_id: int
    note: str | None = None


class DebtResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    type: str
    person_name: str
    amount: Decimal
    paid_amount: Decimal
    status: str
    due_date: date | None
    split_bill_id: int | None
    note: str | None
    created_at: datetime


# --- Fixed Investments ---
class FixedInvestmentCreate(BaseModel):
    name: str = Field(min_length=1, max_length=150)
    asset_type: Literal["bond", "deposit", "gold", "mutual_fund"]
    principal_amount: Decimal = Field(gt=0)
    annual_yield_percent: Decimal = Field(default=Decimal("0"), ge=0, le=500)
    tax_fee_percent: Decimal = Field(default=Decimal("0"), ge=0, le=100)
    admin_fee_monthly: Decimal = Field(default=Decimal("0"), ge=0)
    start_date: date
    maturity_date: date | None = None
    notes: str | None = None


class FixedInvestmentUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=150)
    asset_type: Literal["bond", "deposit", "gold", "mutual_fund"] | None = None
    principal_amount: Decimal | None = Field(default=None, gt=0)
    annual_yield_percent: Decimal | None = Field(default=None, ge=0, le=500)
    tax_fee_percent: Decimal | None = Field(default=None, ge=0, le=100)
    admin_fee_monthly: Decimal | None = Field(default=None, ge=0)
    start_date: date | None = None
    maturity_date: date | None = None
    notes: str | None = None


class FixedInvestmentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    asset_type: str
    principal_amount: Decimal
    annual_yield_percent: Decimal
    tax_fee_percent: Decimal
    admin_fee_monthly: Decimal
    net_yield_percent: Decimal
    start_date: date
    maturity_date: date | None
    notes: str | None
    gross_monthly_return: Decimal
    monthly_fee_deduction: Decimal
    estimated_monthly_return: Decimal
    estimated_annual_return: Decimal
    days_held: int
    accrued_net_return: Decimal
    current_value: Decimal
    maturity_value: Decimal | None = None
    created_at: datetime


# --- Receipt OCR ---
class ReceiptScanItem(BaseModel):
    name: str
    qty: int = Field(default=1, ge=1)
    unit_price: Decimal | None = None
    price: Decimal


class ReceiptScanResponse(BaseModel):
    merchant: str = ""
    date: str = ""
    subtotal: Decimal = Decimal("0")
    discount: Decimal = Decimal("0")
    total: Decimal = Decimal("0")
    tax_and_fee: Decimal = Decimal("0")
    category_hint: str | None = None
    payment_method: str | None = None
    engine_used: str | None = None
    items: list[ReceiptScanItem] = Field(default_factory=list)
    receipt_image_url: str
    ocr_status: Literal["success", "failed"]
    message: str | None = None
