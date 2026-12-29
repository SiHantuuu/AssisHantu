from datetime import datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.core.url_safety import validate_safe_upload_url


class WalletCreate(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    type: Literal["bank", "ewallet", "cash"]
    initial_balance: Decimal = Field(default=Decimal("0"), ge=0)
    color: str | None = Field(default=None, max_length=20)
    icon: str | None = Field(default=None, max_length=50)


class WalletUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=100)
    type: Literal["bank", "ewallet", "cash"] | None = None
    color: str | None = Field(default=None, max_length=20)
    icon: str | None = Field(default=None, max_length=50)


class WalletResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    type: str
    balance: Decimal
    color: str | None
    icon: str | None
    monthly_income: Decimal = Decimal("0")
    monthly_expense: Decimal = Decimal("0")
    created_at: datetime


class WalletsSummaryResponse(BaseModel):
    items: list[WalletResponse]
    total_balance: Decimal
    total_monthly_income: Decimal = Decimal("0")
    total_monthly_expense: Decimal = Decimal("0")


class CategoryCreate(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    type: Literal["income", "expense"]
    icon: str | None = Field(default=None, max_length=50)
    color: str | None = Field(default=None, max_length=20)


class CategoryResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    type: str
    icon: str | None
    color: str | None


class TransactionCreate(BaseModel):
    type: Literal["income", "expense", "transfer"]
    amount: Decimal = Field(gt=0)
    admin_fee: Decimal = Field(default=Decimal("0"), ge=0)
    wallet_id: int
    target_wallet_id: int | None = None
    category_id: int | None = None
    is_recurring_salary: bool = False
    transaction_date: datetime | None = None
    note: str | None = None
    location_name: str | None = Field(default=None, max_length=150)
    latitude: Decimal | None = None
    longitude: Decimal | None = None
    receipt_image_url: str | None = None

    @field_validator("receipt_image_url", mode="before")
    @classmethod
    def check_receipt_url(cls, v: str | None) -> str | None:
        return validate_safe_upload_url(v)

    @model_validator(mode="after")
    def validate_transfer_wallets(self) -> "TransactionCreate":
        if self.type == "transfer":
            if self.target_wallet_id is None:
                raise ValueError("target_wallet_id wajib diisi untuk transfer")
            if self.target_wallet_id == self.wallet_id:
                raise ValueError("Dompet asal dan tujuan tidak boleh sama")
        elif self.target_wallet_id is not None:
            raise ValueError("target_wallet_id hanya berlaku untuk transfer")
        return self


class TransactionUpdate(BaseModel):
    type: Literal["income", "expense", "transfer"] | None = None
    amount: Decimal | None = Field(default=None, gt=0)
    admin_fee: Decimal | None = Field(default=None, ge=0)
    wallet_id: int | None = None
    target_wallet_id: int | None = None
    category_id: int | None = None
    is_recurring_salary: bool | None = None
    transaction_date: datetime | None = None
    note: str | None = None
    location_name: str | None = Field(default=None, max_length=150)


class TransactionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    type: str
    amount: Decimal
    admin_fee: Decimal
    wallet_id: int
    target_wallet_id: int | None
    category_id: int | None
    is_recurring_salary: bool
    transaction_date: datetime
    note: str | None
    location_name: str | None
    latitude: Decimal | None
    longitude: Decimal | None
    receipt_image_url: str | None
    created_at: datetime


class TransactionListResponse(BaseModel):
    items: list[TransactionResponse]
    total: int
    limit: int
    offset: int


class BudgetUpsert(BaseModel):
    category_id: int
    month_year: str = Field(pattern=r"^\d{4}-\d{2}$")
    limit_amount: Decimal = Field(gt=0)
    rollover_enabled: bool = False


class BudgetStatusResponse(BaseModel):
    id: int
    category_id: int
    category_name: str
    category_color: str | None
    month_year: str
    limit_amount: Decimal
    rollover_enabled: bool = False
    rollover_amount: Decimal = Decimal("0.00")
    effective_limit: Decimal = Decimal("0.00")
    spent_amount: Decimal
    remaining_amount: Decimal
    percent: float
    status: Literal["safe", "warning", "overbudget"]


class CategoryExpenseItem(BaseModel):
    category_id: int | None
    category_name: str
    color: str
    total: Decimal


class MonthlyCashflowItem(BaseModel):
    month_year: str
    income: Decimal
    expense: Decimal
    savings_rate_percent: float


class ReportsOverviewResponse(BaseModel):
    month_year: str
    expense_by_category: list[CategoryExpenseItem]
    monthly_cashflow: list[MonthlyCashflowItem]
