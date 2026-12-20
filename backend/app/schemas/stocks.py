from datetime import datetime
from decimal import Decimal
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.core.url_safety import STOCK_SYMBOL_RE


class WatchlistCreate(BaseModel):
    symbol: str = Field(min_length=1, max_length=20)
    display_name: str | None = Field(default=None, max_length=150)
    owned_shares: Decimal = Field(default=Decimal("0"), ge=0)
    avg_buy_price: Decimal = Field(default=Decimal("0"), ge=0)
    target_buy_price: Decimal | None = Field(default=None, ge=0)
    target_sell_price: Decimal | None = Field(default=None, ge=0)
    notes: str | None = None
    alert_enabled: bool = False

    @field_validator("symbol", mode="before")
    @classmethod
    def check_symbol(cls, v: str) -> str:
        cleaned = str(v).strip().upper()
        if not STOCK_SYMBOL_RE.fullmatch(cleaned):
            raise ValueError("Simbol saham hanya boleh huruf, angka, titik, ^, =, _, atau -")
        return cleaned


class WatchlistUpdate(BaseModel):
    display_name: str | None = Field(default=None, max_length=150)
    owned_shares: Decimal | None = Field(default=None, ge=0)
    avg_buy_price: Decimal | None = Field(default=None, ge=0)
    target_buy_price: Decimal | None = Field(default=None, ge=0)
    target_sell_price: Decimal | None = Field(default=None, ge=0)
    notes: str | None = None
    alert_enabled: bool | None = None


class WatchlistItemResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    symbol: str
    display_name: str | None
    owned_shares: Decimal
    avg_buy_price: Decimal
    target_buy_price: Decimal | None
    target_sell_price: Decimal | None
    notes: str | None
    alert_enabled: bool
    current_price: Decimal | None = None
    previous_close: Decimal | None = None
    change_amount: Decimal | None = None
    change_percent: Decimal | None = None
    currency: str | None = None
    market_value_idr: Decimal = Decimal("0")
    unrealized_pl_idr: Decimal = Decimal("0")
    unrealized_pl_percent: float = 0.0
    updated_at: datetime | None = None


class WatchlistSummaryResponse(BaseModel):
    items: list[WatchlistItemResponse]
    total_portfolio_idr: Decimal
    usd_idr_rate: Decimal


class StockHistoryPoint(BaseModel):
    time: str
    open: float
    high: float
    low: float
    close: float


HistoryRange = Literal["1D", "1W", "1M", "3M", "1Y"]


class IdxEmitenItem(BaseModel):
    symbol: str
    code: str
    company_name: str
    sector: str
    board: str
    is_syariah: bool = False
    is_lq45: bool = False
    in_watchlist: bool = False
    current_price: Decimal | None = None
    previous_close: Decimal | None = None
    change_amount: Decimal | None = None
    change_percent: Decimal | None = None
    currency: str | None = "IDR"
    price_updated_at: datetime | None = None


class IdxEmitenListResponse(BaseModel):
    items: list[IdxEmitenItem]
    total: int
    page: int
    limit: int


class IdxSectorItem(BaseModel):
    sector: str
    count: int


class IdxSyncResponse(BaseModel):
    synced_count: int
    source: str


class IdxQuoteBatchRequest(BaseModel):
    symbols: list[str] = Field(min_length=1, max_length=30)

    @field_validator("symbols")
    @classmethod
    def check_symbols(cls, values: list[str]) -> list[str]:
        cleaned: list[str] = []
        for raw in values:
            sym = str(raw).strip().upper()
            if not STOCK_SYMBOL_RE.fullmatch(sym):
                raise ValueError(f"Simbol saham tidak valid: {sym[:20]}")
            cleaned.append(sym)
        return cleaned
