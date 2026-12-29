import csv
import io
import json
from datetime import date, datetime
from decimal import ROUND_HALF_UP, Decimal
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import Response
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.orm import Session
from sqlalchemy import select

from app.core.database import get_db
from app.core.security import get_current_user
from app.core.url_safety import validate_stock_symbol
from app.models.money import (
    Debt,
    FixedInvestment,
    MoneyCategory,
    MonthlyBudget,
    SavingGoal,
    Subscription,
    Transaction,
    Wallet,
)
from app.models.productivity import (
    CalendarEvent,
    Idea,
    JobApplication,
    JobListing,
    Note,
    PeriodCycle,
    StockWatchlist,
)
from app.models.system import User
from app.services.money_core import _month_bounds_utc

router = APIRouter(tags=["data-portability"], dependencies=[Depends(get_current_user)])


def _json_default(val: Any) -> str:
    if isinstance(val, (datetime, date)):
        return val.isoformat()
    if isinstance(val, Decimal):
        return str(val)
    return str(val)


@router.get("/export/transactions")
def export_transactions_csv(
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
    month: str | None = Query(default=None, pattern=r"^\d{4}-\d{2}$"),
) -> Response:
    stmt = select(Transaction).where(Transaction.user_id == current_user.id)
    if month:
        start_utc, end_utc = _month_bounds_utc(month)
        stmt = stmt.where(
            Transaction.transaction_date >= start_utc,
            Transaction.transaction_date < end_utc,
        )
    stmt = stmt.order_by(Transaction.transaction_date.desc(), Transaction.id.desc())
    txs = db.scalars(stmt).all()

    wallets = {
        w.id: w.name
        for w in db.scalars(select(Wallet).where(Wallet.user_id == current_user.id)).all()
    }
    cats = {
        c.id: c.name
        for c in db.scalars(select(MoneyCategory).where(MoneyCategory.user_id == current_user.id)).all()
    }

    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(
        ["Tanggal", "Tipe", "Nominal", "Biaya Admin", "Dompet", "Dompet Tujuan", "Kategori", "Catatan", "Lokasi"]
    )
    for tx in txs:
        writer.writerow(
            [
                tx.transaction_date.isoformat(),
                tx.type,
                str(tx.amount),
                str(tx.admin_fee),
                wallets.get(tx.wallet_id, ""),
                wallets.get(tx.target_wallet_id, "") if tx.target_wallet_id else "",
                cats.get(tx.category_id, "") if tx.category_id else "",
                tx.note or "",
                tx.location_name or "",
            ]
        )

    filename = f"transaksi_{month or 'semua'}.csv"
    return Response(
        content=buf.getvalue().encode("utf-8-sig"),
        media_type="text/csv; charset=utf-8",
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
            "X-Content-Type-Options": "nosniff",
        },
    )


@router.get("/export/backup")
def export_full_backup(
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> Response:
    def _dump(rows: list[Any]) -> list[dict[str, Any]]:
        out: list[dict[str, Any]] = []
        for r in rows:
            out.append({c.name: getattr(r, c.name) for c in r.__table__.columns})
        return out

    payload = {
        "exported_at": datetime.utcnow().isoformat() + "Z",
        "username": current_user.username,
        "wallets": _dump(list(db.scalars(select(Wallet).where(Wallet.user_id == current_user.id)).all())),
        "categories": _dump(list(db.scalars(select(MoneyCategory).where(MoneyCategory.user_id == current_user.id)).all())),
        "transactions": _dump(list(db.scalars(select(Transaction).where(Transaction.user_id == current_user.id)).all())),
        "budgets": _dump(list(db.scalars(select(MonthlyBudget).where(MonthlyBudget.user_id == current_user.id)).all())),
        "subscriptions": _dump(list(db.scalars(select(Subscription).where(Subscription.user_id == current_user.id)).all())),
        "saving_goals": _dump(list(db.scalars(select(SavingGoal).where(SavingGoal.user_id == current_user.id)).all())),
        "debts": _dump(list(db.scalars(select(Debt).where(Debt.user_id == current_user.id)).all())),
        "fixed_investments": _dump(list(db.scalars(select(FixedInvestment).where(FixedInvestment.user_id == current_user.id)).all())),
        "stocks_watchlist": _dump(list(db.scalars(select(StockWatchlist).where(StockWatchlist.user_id == current_user.id)).all())),
        "calendar_events": _dump(list(db.scalars(select(CalendarEvent).where(CalendarEvent.user_id == current_user.id)).all())),
        "period_cycles": _dump(list(db.scalars(select(PeriodCycle).where(PeriodCycle.user_id == current_user.id)).all())),
        "notes": _dump(list(db.scalars(select(Note).where(Note.user_id == current_user.id)).all())),
        "ideas": _dump(list(db.scalars(select(Idea).where(Idea.user_id == current_user.id)).all())),
        "job_applications": _dump(list(db.scalars(select(JobApplication).where(JobApplication.user_id == current_user.id)).all())),
        "job_listings": _dump(list(db.scalars(select(JobListing).where(JobListing.user_id == current_user.id)).all())),
    }
    raw = json.dumps(payload, default=_json_default, ensure_ascii=False, indent=2)
    filename = f"assisthantu_backup_{date.today().isoformat()}.json"
    return Response(
        content=raw.encode("utf-8"),
        media_type="application/json; charset=utf-8",
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
            "X-Content-Type-Options": "nosniff",
        },
    )


class StockTradeCreate(BaseModel):
    symbol: str = Field(min_length=1, max_length=20)
    side: Literal["buy", "sell"]
    shares: Decimal = Field(gt=0)
    price: Decimal = Field(ge=0)
    fee: Decimal = Field(default=Decimal("0"), ge=0)
    trade_date: date
    note: str | None = None


class StockDividendCreate(BaseModel):
    symbol: str = Field(min_length=1, max_length=20)
    amount_idr: Decimal = Field(gt=0)
    ex_date: date | None = None
    pay_date: date
    wallet_id: int | None = None
    note: str | None = None


@router.get("/stocks/trades")
def list_stock_trades(
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> dict[str, Any]:
    rows = db.execute(
        text(
            """
            SELECT id, symbol, side, shares, price, fee, realized_pl_idr, trade_date, note, created_at
            FROM stock_trades
            WHERE user_id = :uid
            ORDER BY trade_date DESC, id DESC
            LIMIT 100
            """
        ),
        {"uid": current_user.id},
    ).mappings().all()
    total_realized = sum((Decimal(str(r["realized_pl_idr"])) for r in rows), Decimal("0.00"))
    return {
        "total_realized_pl_idr": str(total_realized),
        "items": [
            {k: (_json_default(v) if not isinstance(v, (int, str, type(None))) else v) for k, v in dict(r).items()}
            for r in rows
        ],
    }


@router.post("/stocks/trades", status_code=status.HTTP_201_CREATED)
def create_stock_trade(
    payload: StockTradeCreate,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> dict[str, Any]:
    sym = validate_stock_symbol(payload.symbol)
    watch = db.scalar(
        select(StockWatchlist).where(
            StockWatchlist.user_id == current_user.id, StockWatchlist.symbol == sym
        )
    )
    realized = Decimal("0.00")
    if watch is not None:
        curr_shares = Decimal(watch.owned_shares or 0)
        curr_avg = Decimal(watch.avg_buy_price or 0)
        if payload.side == "buy":
            new_shares = curr_shares + payload.shares
            total_cost = (curr_shares * curr_avg) + (payload.shares * payload.price) + payload.fee
            watch.owned_shares = new_shares
            watch.avg_buy_price = (total_cost / new_shares).quantize(
                Decimal("0.01"), rounding=ROUND_HALF_UP
            )
        else:
            if payload.shares > curr_shares:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Jumlah jual melebihi saham yang dimiliki di watchlist",
                )
            realized = (
                (payload.price - curr_avg) * payload.shares - payload.fee
            ).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
            watch.owned_shares = curr_shares - payload.shares
            if watch.owned_shares == 0:
                watch.avg_buy_price = Decimal("0.00")

    row = db.execute(
        text(
            """
            INSERT INTO stock_trades (user_id, symbol, side, shares, price, fee, realized_pl_idr, trade_date, note)
            VALUES (:uid, :symbol, :side, :shares, :price, :fee, :realized, :trade_date, :note)
            RETURNING id, symbol, side, shares, price, fee, realized_pl_idr, trade_date, note
            """
        ),
        {
            "uid": current_user.id,
            "symbol": sym,
            "side": payload.side,
            "shares": payload.shares,
            "price": payload.price,
            "fee": payload.fee,
            "realized": realized,
            "trade_date": payload.trade_date,
            "note": payload.note,
        },
    ).mappings().one()
    db.commit()
    return {k: (_json_default(v) if not isinstance(v, (int, str, type(None))) else v) for k, v in dict(row).items()}


@router.get("/stocks/dividends")
def list_stock_dividends(
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> dict[str, Any]:
    rows = db.execute(
        text(
            """
            SELECT id, symbol, amount_idr, ex_date, pay_date, wallet_id, note
            FROM stock_dividends
            WHERE user_id = :uid
            ORDER BY pay_date DESC, id DESC
            LIMIT 100
            """
        ),
        {"uid": current_user.id},
    ).mappings().all()
    total_div = sum((Decimal(str(r["amount_idr"])) for r in rows), Decimal("0.00"))
    return {
        "total_dividend_idr": str(total_div),
        "items": [
            {k: (_json_default(v) if not isinstance(v, (int, str, type(None))) else v) for k, v in dict(r).items()}
            for r in rows
        ],
    }


class CsvImportRow(BaseModel):
    transaction_date: str | None = None
    type: Literal["income", "expense"] = "expense"
    amount: Decimal = Field(gt=0)
    note: str | None = Field(default=None, max_length=500)
    category_name: str | None = Field(default=None, max_length=100)


class CsvImportRequest(BaseModel):
    wallet_id: int
    rows: list[CsvImportRow] = Field(min_length=1, max_length=500)


def _parse_flexible_date(raw: str | None) -> datetime:
    if not raw or not raw.strip():
        return datetime.utcnow()
    s = raw.strip()
    for fmt in (
        "%Y-%m-%d",
        "%d/%m/%Y",
        "%d-%m-%Y",
        "%Y/%m/%d",
        "%Y-%m-%d %H:%M:%S",
        "%d/%m/%Y %H:%M",
    ):
        try:
            return datetime.strptime(s[:19], fmt)
        except ValueError:
            continue
    try:
        return datetime.fromisoformat(s.replace("Z", "+00:00")).replace(tzinfo=None)
    except ValueError:
        return datetime.utcnow()


@router.post("/import/transactions", status_code=status.HTTP_201_CREATED)
def import_transactions_csv(
    payload: CsvImportRequest,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> dict[str, Any]:
    wallet = db.scalar(
        select(Wallet).where(Wallet.id == payload.wallet_id, Wallet.user_id == current_user.id)
    )
    if wallet is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Dompet tidak ditemukan")

    existing_cats = {
        (c.type, c.name.strip().lower()): c.id
        for c in db.scalars(select(MoneyCategory).where(MoneyCategory.user_id == current_user.id)).all()
    }
    imported = 0
    for row in payload.rows:
        cat_id: int | None = None
        if row.category_name and row.category_name.strip():
            cat_id = existing_cats.get((row.type, row.category_name.strip().lower()))
        db.add(
            Transaction(
                user_id=current_user.id,
                type=row.type,
                amount=row.amount.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP),
                wallet_id=wallet.id,
                category_id=cat_id,
                transaction_date=_parse_flexible_date(row.transaction_date),
                note=(row.note or "").strip() or "Impor CSV",
            )
        )
        imported += 1

    db.commit()
    return {"imported_count": imported}


@router.post("/stocks/dividends", status_code=status.HTTP_201_CREATED)
def create_stock_dividend(
    payload: StockDividendCreate,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> dict[str, Any]:
    sym = validate_stock_symbol(payload.symbol)
    if payload.wallet_id is not None:
        wallet = db.scalar(
            select(Wallet).where(Wallet.id == payload.wallet_id, Wallet.user_id == current_user.id)
        )
        if wallet is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Dompet tidak ditemukan")
        div_cat = db.scalar(
            select(MoneyCategory).where(
                MoneyCategory.user_id == current_user.id,
                MoneyCategory.type == "income",
                MoneyCategory.name.ilike("%dividen%"),
            )
        )
        db.add(
            Transaction(
                user_id=current_user.id,
                type="income",
                amount=payload.amount_idr,
                wallet_id=wallet.id,
                category_id=div_cat.id if div_cat else None,
                note=payload.note or f"Dividen Saham {sym}",
            )
        )

    row = db.execute(
        text(
            """
            INSERT INTO stock_dividends (user_id, symbol, amount_idr, ex_date, pay_date, wallet_id, note)
            VALUES (:uid, :symbol, :amount_idr, :ex_date, :pay_date, :wallet_id, :note)
            RETURNING id, symbol, amount_idr, ex_date, pay_date, wallet_id, note
            """
        ),
        {
            "uid": current_user.id,
            "symbol": sym,
            "amount_idr": payload.amount_idr,
            "ex_date": payload.ex_date,
            "pay_date": payload.pay_date,
            "wallet_id": payload.wallet_id,
            "note": payload.note,
        },
    ).mappings().one()
    db.commit()
    return {k: (_json_default(v) if not isinstance(v, (int, str, type(None))) else v) for k, v in dict(row).items()}
