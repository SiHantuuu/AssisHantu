import asyncio
from datetime import UTC, datetime, timedelta
from decimal import ROUND_HALF_UP, Decimal
from typing import Any
from urllib.parse import quote

import httpx
from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.orm import Session

from app.core.url_safety import STOCK_SYMBOL_RE

YAHOO_CHART_URL = "https://query1.finance.yahoo.com/v8/finance/chart/{symbol}"
YAHOO_HEADERS = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)"}

from app.models.productivity import StockPriceCache, StockWatchlist
from app.models.system import AppSetting, User
from app.schemas.stocks import (
    HistoryRange,
    StockHistoryPoint,
    WatchlistItemResponse,
    WatchlistSummaryResponse,
)

DEFAULT_USD_IDR = Decimal("16200")


def get_usd_idr_rate(db: Session) -> Decimal:
    row = db.scalar(
        select(AppSetting)
        .where(AppSetting.key == "usd_idr_rate")
        .order_by(AppSetting.updated_at.desc())
        .limit(1)
    )
    if row and isinstance(row.value, dict) and row.value.get("rate"):
        try:
            return Decimal(str(row.value["rate"]))
        except Exception:
            pass
    return DEFAULT_USD_IDR


def set_usd_idr_rate(db: Session, rate: Decimal) -> None:
    first_user_id = db.scalar(select(func.min(User.id)))
    if first_user_id is None:
        return
    stmt = (
        pg_insert(AppSetting)
        .values(
            user_id=first_user_id,
            key="usd_idr_rate",
            value={"rate": float(rate), "updated_at": datetime.now(UTC).isoformat()},
        )
        .on_conflict_do_update(
            index_elements=["user_id", "key"],
            set_={
                "value": {"rate": float(rate), "updated_at": datetime.now(UTC).isoformat()},
                "updated_at": datetime.now(UTC),
            },
        )
    )
    db.execute(stmt)


async def fetch_yahoo_chart_quote(
    client: httpx.AsyncClient, symbol: str
) -> dict[str, Any] | None:
    sym = symbol.strip().upper()
    if not STOCK_SYMBOL_RE.fullmatch(sym):
        return None
    try:
        resp = await client.get(
            YAHOO_CHART_URL.format(symbol=quote(sym, safe="")),
            params={"range": "1mo", "interval": "1d"},
            headers=YAHOO_HEADERS,
            timeout=12.0,
        )
        if resp.status_code != 200:
            return None
        payload = resp.json()
        results = (payload.get("chart") or {}).get("result") or []
        if not results:
            return None

        res = results[0]
        meta = res.get("meta") or {}
        timestamps = res.get("timestamp") or []
        quote0 = ((res.get("indicators") or {}).get("quote") or [{}])[0]
        opens = quote0.get("open") or []
        highs = quote0.get("high") or []
        lows = quote0.get("low") or []
        closes = quote0.get("close") or []

        history_1m: list[dict[str, Any]] = []
        valid_closes: list[float] = []
        for idx, ts in enumerate(timestamps):
            c_val = closes[idx] if idx < len(closes) else None
            o_val = opens[idx] if idx < len(opens) else None
            h_val = highs[idx] if idx < len(highs) else None
            l_val = lows[idx] if idx < len(lows) else None
            if c_val is None:
                continue
            c_f = round(float(c_val), 2)
            valid_closes.append(c_f)
            history_1m.append(
                {
                    "time": datetime.fromtimestamp(int(ts), tz=UTC).strftime("%Y-%m-%d"),
                    "open": round(float(o_val if o_val is not None else c_f), 2),
                    "high": round(float(h_val if h_val is not None else c_f), 2),
                    "low": round(float(l_val if l_val is not None else c_f), 2),
                    "close": c_f,
                }
            )

        raw_price = meta.get("regularMarketPrice")
        if raw_price is None and valid_closes:
            raw_price = valid_closes[-1]
        if raw_price is None:
            return None

        current = Decimal(str(round(float(raw_price), 2)))
        if len(valid_closes) >= 2:
            prev = Decimal(str(valid_closes[-2]))
        elif meta.get("previousClose") is not None:
            prev = Decimal(str(round(float(meta["previousClose"]), 2)))
        else:
            prev = current

        change_amt = current - prev
        change_pct = (
            ((change_amt / prev) * Decimal("100")).quantize(Decimal("0.0001"), rounding=ROUND_HALF_UP)
            if prev > 0
            else Decimal("0")
        )
        currency = str(meta.get("currency") or ("IDR" if symbol.upper().endswith(".JK") else "USD"))

        return {
            "current_price": current,
            "previous_close": prev,
            "change_amount": change_amt,
            "change_percent": change_pct,
            "currency": currency,
            "history_1m": history_1m,
        }
    except Exception:
        return None


async def _fetch_usd_idr_async() -> Decimal | None:
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            q = await fetch_yahoo_chart_quote(client, "USDIDR=X")
            if q and q.get("current_price"):
                return Decimal(str(q["current_price"]))
    except Exception:
        pass
    return None


async def refresh_symbol_cache(db: Session, symbol: str) -> None:
    async with httpx.AsyncClient(timeout=12.0) as client:
        quote = await fetch_yahoo_chart_quote(client, symbol)
    if quote is None:
        return

    stmt = (
        pg_insert(StockPriceCache)
        .values(symbol=symbol, updated_at=datetime.now(UTC), **quote)
        .on_conflict_do_update(
            index_elements=["symbol"],
            set_={**quote, "updated_at": datetime.now(UTC)},
        )
    )
    db.execute(stmt)
    db.commit()


async def refresh_all_stocks(db: Session) -> int:
    symbols = list(db.scalars(select(StockWatchlist.symbol).distinct()).all())
    for sym in symbols:
        await refresh_symbol_cache(db, sym)

    fx = await _fetch_usd_idr_async()
    if fx is not None and fx > 0:
        set_usd_idr_rate(db, fx)
        db.commit()
    return len(symbols)


async def _fetch_history_async(symbol: str, range_key: HistoryRange) -> list[StockHistoryPoint]:
    mapping = {
        "1D": ("5d", "15m"),
        "1W": ("5d", "1h"),
        "1M": ("1mo", "1d"),
        "3M": ("3mo", "1d"),
        "1Y": ("1y", "1d"),
    }
    sym = symbol.strip().upper()
    if not STOCK_SYMBOL_RE.fullmatch(sym):
        return []
    period, interval = mapping[range_key]
    try:
        async with httpx.AsyncClient(timeout=12.0) as client:
            resp = await client.get(
                YAHOO_CHART_URL.format(symbol=quote(sym, safe="")),
                params={"range": period, "interval": interval},
                headers=YAHOO_HEADERS,
            )
            if resp.status_code != 200:
                return []
            results = (resp.json().get("chart") or {}).get("result") or []
            if not results:
                return []
            res = results[0]
            timestamps = res.get("timestamp") or []
            quote0 = ((res.get("indicators") or {}).get("quote") or [{}])[0]
            opens = quote0.get("open") or []
            highs = quote0.get("high") or []
            lows = quote0.get("low") or []
            closes = quote0.get("close") or []

            points: list[StockHistoryPoint] = []
            point_dates: list[str] = []
            for idx, ts in enumerate(timestamps):
                c_val = closes[idx] if idx < len(closes) else None
                if c_val is None:
                    continue
                c_f = round(float(c_val), 2)
                o_val = opens[idx] if idx < len(opens) else None
                h_val = highs[idx] if idx < len(highs) else None
                l_val = lows[idx] if idx < len(lows) else None
                dt_utc = datetime.fromtimestamp(int(ts), tz=UTC)
                day_key = dt_utc.strftime("%Y-%m-%d")
                time_str = day_key if interval == "1d" else str(int(ts))
                point_dates.append(day_key)
                points.append(
                    StockHistoryPoint(
                        time=time_str,
                        open=round(float(o_val if o_val is not None else c_f), 2),
                        high=round(float(h_val if h_val is not None else c_f), 2),
                        low=round(float(l_val if l_val is not None else c_f), 2),
                        close=c_f,
                    )
                )
            if range_key == "1D" and len(points) > 1 and point_dates:
                last_day = point_dates[-1]
                same_day_pts = [pt for pt, d in zip(points, point_dates) if d == last_day]
                if len(same_day_pts) >= 4:
                    return same_day_pts
            return points
    except Exception:
        return []


async def get_stock_history(
    db: Session, symbol: str, range_key: HistoryRange
) -> list[StockHistoryPoint]:
    cache = db.get(StockPriceCache, symbol)
    cutoff = datetime.now(UTC) - timedelta(minutes=30)
    if (
        range_key == "1M"
        and cache is not None
        and cache.history_1m
        and cache.updated_at is not None
        and cache.updated_at >= cutoff
    ):
        return [StockHistoryPoint(**p) for p in cache.history_1m]

    points = await _fetch_history_async(symbol, range_key)
    if points:
        if range_key == "1M":
            raw_pts = [p.model_dump() for p in points]
            last_close = Decimal(str(points[-1].close))
            prev_close = Decimal(str(points[-2].close)) if len(points) >= 2 else last_close
            chg = last_close - prev_close
            chg_pct = (
                ((chg / prev_close) * Decimal("100")).quantize(
                    Decimal("0.0001"), rounding=ROUND_HALF_UP
                )
                if prev_close > 0
                else Decimal("0")
            )
            curr = "IDR" if symbol.endswith(".JK") or symbol == "USDIDR=X" else "USD"
            stmt = (
                pg_insert(StockPriceCache)
                .values(
                    symbol=symbol,
                    current_price=last_close,
                    previous_close=prev_close,
                    change_amount=chg,
                    change_percent=chg_pct,
                    currency=curr,
                    history_1m=raw_pts,
                    updated_at=datetime.now(UTC),
                )
                .on_conflict_do_update(
                    index_elements=["symbol"],
                    set_={
                        "current_price": last_close,
                        "previous_close": prev_close,
                        "change_amount": chg,
                        "change_percent": chg_pct,
                        "history_1m": raw_pts,
                        "updated_at": datetime.now(UTC),
                    },
                )
            )
            db.execute(stmt)
            db.commit()
        return points
    if cache and cache.history_1m:
        return [StockHistoryPoint(**p) for p in cache.history_1m]
    return []


def build_watchlist_summary(db: Session, user_id: int) -> WatchlistSummaryResponse:
    watchlist = list(
        db.scalars(
            select(StockWatchlist)
            .where(StockWatchlist.user_id == user_id)
            .order_by(StockWatchlist.id.asc())
        ).all()
    )
    caches = {c.symbol: c for c in db.scalars(select(StockPriceCache)).all()}
    usd_idr = get_usd_idr_rate(db)

    items: list[WatchlistItemResponse] = []
    total_idr = Decimal("0.00")

    for w in watchlist:
        c = caches.get(w.symbol)
        currency = c.currency if c and c.currency else ("IDR" if w.symbol.endswith(".JK") else "USD")
        fx = Decimal("1") if currency == "IDR" else usd_idr
        curr_price = c.current_price if c else None

        mv_idr = Decimal("0.00")
        pl_idr = Decimal("0.00")
        pl_pct = 0.0

        if curr_price is not None and w.owned_shares > 0:
            mv_idr = (w.owned_shares * curr_price * fx).quantize(
                Decimal("0.01"), rounding=ROUND_HALF_UP
            )
            cost_idr = (w.owned_shares * w.avg_buy_price * fx).quantize(
                Decimal("0.01"), rounding=ROUND_HALF_UP
            )
            pl_idr = mv_idr - cost_idr
            if cost_idr > 0:
                pl_pct = round(float((pl_idr / cost_idr) * Decimal("100")), 2)
            total_idr += mv_idr

        items.append(
            WatchlistItemResponse(
                id=w.id,
                symbol=w.symbol,
                display_name=w.display_name,
                owned_shares=w.owned_shares,
                avg_buy_price=w.avg_buy_price,
                target_buy_price=w.target_buy_price,
                target_sell_price=w.target_sell_price,
                notes=w.notes,
                alert_enabled=w.alert_enabled,
                current_price=c.current_price if c else None,
                previous_close=c.previous_close if c else None,
                change_amount=c.change_amount if c else None,
                change_percent=c.change_percent if c else None,
                currency=currency,
                market_value_idr=mv_idr,
                unrealized_pl_idr=pl_idr,
                unrealized_pl_percent=pl_pct,
                updated_at=c.updated_at if c else None,
            )
        )

    return WatchlistSummaryResponse(
        items=items,
        total_portfolio_idr=total_idr,
        usd_idr_rate=usd_idr,
    )
