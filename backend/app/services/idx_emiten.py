import asyncio
import csv
import io
import json
from datetime import UTC, datetime, timedelta
from decimal import ROUND_HALF_UP, Decimal
from pathlib import Path
from typing import Any

import httpx
from sqlalchemy import func, or_, select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.orm import Session

from app.models.productivity import IdxEmiten, StockPriceCache, StockWatchlist
from app.schemas.stocks import (
    IdxEmitenItem,
    IdxEmitenListResponse,
    IdxSectorItem,
    IdxSyncResponse,
)
from app.services.stocks import fetch_yahoo_chart_quote

SEED_PATH = Path(__file__).resolve().parent.parent / "data" / "idx_emiten_seed.json"
CACHE_TTL_MINUTES = 30

IDX_REMOTE_BASE = "https://raw.githubusercontent.com/wildangunawan/Dataset-Saham-IDX/master/List%20Emiten"
SECTOR_FILES: dict[str, str] = {
    "Basic%20Materials.csv": "Barang Baku",
    "Consumer%20Cyclicals.csv": "Konsumen Siklikal",
    "Consumer%20Non-Cyclicals.csv": "Konsumen Non-Siklikal",
    "Energy.csv": "Energi",
    "Financials.csv": "Keuangan",
    "Healthcare.csv": "Kesehatan",
    "Industrials.csv": "Perindustrian",
    "Infrastructures.csv": "Infrastruktur",
    "Properties%20%26%20Real%20Estate.csv": "Properti & Real Estat",
    "Technology.csv": "Teknologi",
    "Transportation%20%26%20Logistic.csv": "Transportasi & Logistik",
}


SHARIA_FINANCE_CODES = {"BRIS", "BTPS", "PNBS", "BANK"}
NON_SHARIA_EXTRA_CODES = {"GGRM", "HMSP", "WIIM", "ITIC", "RMBA", "MLBI", "DLTA", "BUMI", "INCO"}
NON_SHARIA_KEYWORDS = (
    "bank ",
    "asuransi",
    "finance",
    "multifinance",
    "sekuritas",
    "modal ventura",
    "leasing",
    "pembiayaan",
    "dana pensiun",
)


def _classify_syariah(code: str, company_name: str, sector: str) -> bool:
    if code in SHARIA_FINANCE_CODES:
        return True
    if code in NON_SHARIA_EXTRA_CODES or sector == "Keuangan":
        return False
    name_l = company_name.lower()
    return not any(kw in name_l for kw in NON_SHARIA_KEYWORDS)


def _upsert_emiten_rows(db: Session, items: list[dict[str, Any]]) -> int:
    if not items:
        return 0
    now_utc = datetime.now(UTC)
    rows = [
        {
            "symbol": str(item["symbol"])[:20],
            "code": str(item["code"])[:10],
            "company_name": str(item["company_name"])[:255],
            "sector": str(item.get("sector", "Lainnya"))[:100],
            "board": str(item.get("board", "Utama"))[:50],
            "is_syariah": bool(item.get("is_syariah", False)),
            "is_lq45": bool(item.get("is_lq45", False)),
            "is_active": True,
            "updated_at": now_utc,
        }
        for item in items
    ]
    # Batch upsert in chunks of 250
    for i in range(0, len(rows), 250):
        chunk = rows[i : i + 250]
        stmt = pg_insert(IdxEmiten).values(chunk)
        stmt = stmt.on_conflict_do_update(
            index_elements=["symbol"],
            set_={
                "code": stmt.excluded.code,
                "company_name": stmt.excluded.company_name,
                "sector": stmt.excluded.sector,
                "board": stmt.excluded.board,
                "is_syariah": stmt.excluded.is_syariah,
                "is_lq45": stmt.excluded.is_lq45,
                "is_active": True,
                "updated_at": now_utc,
            },
        )
        db.execute(stmt)
    db.commit()
    return len(rows)


def seed_idx_from_local_if_empty(db: Session) -> int:
    existing_count = db.scalar(select(func.count(IdxEmiten.symbol))) or 0
    lq45_count = (
        db.scalar(select(func.count(IdxEmiten.symbol)).where(IdxEmiten.is_lq45.is_(True))) or 0
    )
    if existing_count > 0 and lq45_count > 0:
        return 0
    if not SEED_PATH.exists():
        return 0
    data = json.loads(SEED_PATH.read_text(encoding="utf-8"))
    return _upsert_emiten_rows(db, data)


async def sync_idx_emiten(db: Session, online: bool = True) -> IdxSyncResponse:
    if online:
        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                r_all = await client.get(f"{IDX_REMOTE_BASE}/all.csv")
                r_all.raise_for_status()
                all_rows = list(csv.DictReader(io.StringIO(r_all.text)))

                sector_map: dict[str, str] = {}
                for fname, label in SECTOR_FILES.items():
                    try:
                        rs = await client.get(f"{IDX_REMOTE_BASE}/Sectors/{fname}")
                        if rs.status_code == 200:
                            for sr in csv.DictReader(io.StringIO(rs.text)):
                                c = (sr.get("code") or sr.get("Code") or "").strip().upper()
                                if c:
                                    sector_map[c] = label
                    except Exception:
                        continue

                lq45_codes: set[str] = set()
                try:
                    r_lq = await client.get(f"{IDX_REMOTE_BASE}/LQ45.csv")
                    if r_lq.status_code == 200:
                        for lr in csv.DictReader(io.StringIO(r_lq.text)):
                            lc = (lr.get("code") or lr.get("Code") or "").strip().upper()
                            if lc:
                                lq45_codes.add(lc)
                except Exception:
                    pass

                items: list[dict[str, Any]] = []
                seen: set[str] = set()
                for row in all_rows:
                    code = (row.get("code") or "").strip().upper()
                    name = (row.get("name") or "").strip()
                    board = (row.get("listingBoard") or "").strip()
                    if not code or code in seen:
                        continue
                    seen.add(code)
                    sec = sector_map.get(code, "Lainnya")
                    items.append(
                        {
                            "symbol": f"{code}.JK",
                            "code": code,
                            "company_name": name or code,
                            "sector": sec,
                            "board": board or "Utama",
                            "is_syariah": _classify_syariah(code, name or code, sec),
                            "is_lq45": code in lq45_codes,
                        }
                    )
                if items:
                    count = _upsert_emiten_rows(db, items)
                    return IdxSyncResponse(synced_count=count, source="online")
        except Exception:
            pass

    if SEED_PATH.exists():
        data = json.loads(SEED_PATH.read_text(encoding="utf-8"))
        count = _upsert_emiten_rows(db, data)
        return IdxSyncResponse(synced_count=count, source="local_seed")
    return IdxSyncResponse(synced_count=0, source="empty")


def list_idx_emiten(
    db: Session,
    user_id: int,
    q: str | None = None,
    sector: str | None = None,
    board: str | None = None,
    syariah: bool | None = None,
    lq45: bool | None = None,
    page: int = 1,
    limit: int = 30,
) -> IdxEmitenListResponse:
    seed_idx_from_local_if_empty(db)

    base = select(IdxEmiten).where(IdxEmiten.is_active.is_(True))
    if q and q.strip():
        pat = f"%{q.strip()}%"
        base = base.where(
            or_(
                IdxEmiten.code.ilike(pat),
                IdxEmiten.company_name.ilike(pat),
                IdxEmiten.symbol.ilike(pat),
            )
        )
    if sector and sector.strip() and sector.strip().lower() != "all":
        base = base.where(IdxEmiten.sector == sector.strip())
    if board and board.strip() and board.strip().lower() != "all":
        if board.strip().lower() == "healthy":
            base = base.where(IdxEmiten.board != "Pemantauan Khusus")
        else:
            base = base.where(IdxEmiten.board == board.strip())
    if syariah is not None:
        base = base.where(IdxEmiten.is_syariah.is_(syariah))
    if lq45 is not None:
        base = base.where(IdxEmiten.is_lq45.is_(lq45))

    total = db.scalar(select(func.count()).select_from(base.subquery())) or 0
    offset = (page - 1) * limit
    rows = list(db.scalars(base.order_by(IdxEmiten.code.asc()).offset(offset).limit(limit)).all())

    symbols = [r.symbol for r in rows]
    caches = (
        {
            c.symbol: c
            for c in db.scalars(
                select(StockPriceCache).where(StockPriceCache.symbol.in_(symbols))
            ).all()
        }
        if symbols
        else {}
    )
    watched = (
        set(
            db.scalars(
                select(StockWatchlist.symbol).where(
                    StockWatchlist.user_id == user_id,
                    StockWatchlist.symbol.in_(symbols),
                )
            ).all()
        )
        if symbols
        else set()
    )

    items: list[IdxEmitenItem] = []
    for r in rows:
        c = caches.get(r.symbol)
        items.append(
            IdxEmitenItem(
                symbol=r.symbol,
                code=r.code,
                company_name=r.company_name,
                sector=r.sector,
                board=r.board,
                is_syariah=r.is_syariah,
                is_lq45=r.is_lq45,
                in_watchlist=r.symbol in watched,
                current_price=c.current_price if c else None,
                previous_close=c.previous_close if c else None,
                change_amount=c.change_amount if c else None,
                change_percent=c.change_percent if c else None,
                currency=c.currency if c else "IDR",
                price_updated_at=c.updated_at if c else None,
            )
        )

    return IdxEmitenListResponse(items=items, total=total, page=page, limit=limit)


def list_idx_sectors(db: Session) -> list[IdxSectorItem]:
    seed_idx_from_local_if_empty(db)
    rows = db.execute(
        select(IdxEmiten.sector, func.count(IdxEmiten.symbol))
        .where(IdxEmiten.is_active.is_(True))
        .group_by(IdxEmiten.sector)
        .order_by(func.count(IdxEmiten.symbol).desc(), IdxEmiten.sector.asc())
    ).all()
    return [IdxSectorItem(sector=str(r[0]), count=int(r[1])) for r in rows]


async def _fetch_batch_quotes_async(symbols: list[str]) -> dict[str, dict[str, Any]]:
    if not symbols:
        return {}
    sem = asyncio.Semaphore(8)
    results: dict[str, dict[str, Any]] = {}

    async with httpx.AsyncClient(timeout=12.0) as client:
        async def _one(sym: str) -> None:
            async with sem:
                q = await fetch_yahoo_chart_quote(client, sym)
                if q:
                    results[sym] = q

        await asyncio.gather(*(_one(s) for s in symbols))
    return results


async def fetch_and_cache_batch_quotes(db: Session, symbols: list[str]) -> dict[str, dict[str, Any]]:
    clean_syms = list(dict.fromkeys(s.strip().upper() for s in symbols if s.strip()))[:30]
    if not clean_syms:
        return {}

    cutoff = datetime.now(UTC) - timedelta(minutes=CACHE_TTL_MINUTES)
    existing = {
        c.symbol: c
        for c in db.scalars(
            select(StockPriceCache).where(StockPriceCache.symbol.in_(clean_syms))
        ).all()
    }

    stale_syms = [
        s
        for s in clean_syms
        if s not in existing
        or existing[s].current_price is None
        or existing[s].updated_at < cutoff
    ]

    if stale_syms:
        fetched = await _fetch_batch_quotes_async(stale_syms)
        now_utc = datetime.now(UTC)
        for sym, q in fetched.items():
            stmt = (
                pg_insert(StockPriceCache)
                .values(symbol=sym, updated_at=now_utc, **q)
                .on_conflict_do_update(
                    index_elements=["symbol"],
                    set_={**q, "updated_at": now_utc},
                )
            )
            db.execute(stmt)
        if fetched:
            db.commit()

    refreshed = db.scalars(
        select(StockPriceCache).where(StockPriceCache.symbol.in_(clean_syms))
    ).all()
    return {
        c.symbol: {
            "current_price": str(c.current_price) if c.current_price is not None else None,
            "previous_close": str(c.previous_close) if c.previous_close is not None else None,
            "change_amount": str(c.change_amount) if c.change_amount is not None else None,
            "change_percent": str(c.change_percent) if c.change_percent is not None else None,
            "currency": c.currency or "IDR",
            "updated_at": c.updated_at.isoformat() if c.updated_at else None,
        }
        for c in refreshed
    }
