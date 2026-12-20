from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user
from app.core.url_safety import validate_stock_symbol
from app.models.productivity import StockWatchlist
from app.models.system import User
from app.schemas.stocks import (
    HistoryRange,
    IdxEmitenListResponse,
    IdxQuoteBatchRequest,
    IdxSectorItem,
    IdxSyncResponse,
    StockHistoryPoint,
    WatchlistCreate,
    WatchlistItemResponse,
    WatchlistSummaryResponse,
    WatchlistUpdate,
)
from app.services import idx_emiten as idx_svc
from app.services import stocks as svc

router = APIRouter(prefix="/stocks", tags=["stocks"], dependencies=[Depends(get_current_user)])


@router.get("/watchlist", response_model=WatchlistSummaryResponse)
def get_watchlist(
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> WatchlistSummaryResponse:
    return svc.build_watchlist_summary(db, current_user.id)


@router.post("/watchlist", response_model=WatchlistItemResponse, status_code=status.HTTP_201_CREATED)
async def add_watchlist(
    payload: WatchlistCreate,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> WatchlistItemResponse:
    sym = payload.symbol.strip().upper()
    item = StockWatchlist(
        user_id=current_user.id,
        symbol=sym,
        display_name=payload.display_name or sym,
        owned_shares=payload.owned_shares,
        avg_buy_price=payload.avg_buy_price,
        target_buy_price=payload.target_buy_price,
        target_sell_price=payload.target_sell_price,
        notes=payload.notes,
        alert_enabled=payload.alert_enabled,
    )
    db.add(item)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT, detail="Simbol saham sudah ada di watchlist"
        ) from exc

    await svc.refresh_symbol_cache(db, sym)
    summary = svc.build_watchlist_summary(db, current_user.id)
    for row in summary.items:
        if row.symbol == sym:
            return row
    raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Stock error")


@router.patch("/watchlist/{item_id}", response_model=WatchlistItemResponse)
def update_watchlist(
    item_id: int,
    payload: WatchlistUpdate,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> WatchlistItemResponse:
    item = db.scalar(
        select(StockWatchlist).where(StockWatchlist.id == item_id, StockWatchlist.user_id == current_user.id)
    )
    if item is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Emiten tidak ditemukan")
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(item, k, v)
    db.commit()
    summary = svc.build_watchlist_summary(db, current_user.id)
    for row in summary.items:
        if row.id == item_id:
            return row
    raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Emiten tidak ditemukan")


@router.delete("/watchlist/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_watchlist(
    item_id: int,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> None:
    item = db.scalar(
        select(StockWatchlist).where(StockWatchlist.id == item_id, StockWatchlist.user_id == current_user.id)
    )
    if item is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Emiten tidak ditemukan")
    db.delete(item)
    db.commit()


@router.get("/idx", response_model=IdxEmitenListResponse)
def get_idx_directory(
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
    q: str | None = Query(default=None),
    sector: str | None = Query(default=None),
    board: str | None = Query(default=None),
    syariah: bool | None = Query(default=None),
    lq45: bool | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=30, ge=1, le=100),
) -> IdxEmitenListResponse:
    return idx_svc.list_idx_emiten(
        db,
        current_user.id,
        q=q,
        sector=sector,
        board=board,
        syariah=syariah,
        lq45=lq45,
        page=page,
        limit=limit,
    )


@router.get("/market-overview")
async def get_market_overview(db: Annotated[Session, Depends(get_db)]) -> dict[str, dict[str, object]]:
    return await idx_svc.fetch_and_cache_batch_quotes(db, ["^JKSE", "USDIDR=X"])


@router.get("/idx/sectors", response_model=list[IdxSectorItem])
def get_idx_sectors(db: Annotated[Session, Depends(get_db)]) -> list[IdxSectorItem]:
    return idx_svc.list_idx_sectors(db)


@router.post("/idx/sync", response_model=IdxSyncResponse)
async def sync_idx_directory(db: Annotated[Session, Depends(get_db)]) -> IdxSyncResponse:
    return await idx_svc.sync_idx_emiten(db, online=True)


@router.post("/idx/quote-batch")
async def quote_idx_batch(
    payload: IdxQuoteBatchRequest, db: Annotated[Session, Depends(get_db)]
) -> dict[str, dict[str, object]]:
    return await idx_svc.fetch_and_cache_batch_quotes(db, payload.symbols)


@router.get("/{symbol}/history", response_model=list[StockHistoryPoint])
async def stock_history(
    symbol: str,
    db: Annotated[Session, Depends(get_db)],
    range: HistoryRange = Query(default="1M"),
) -> list[StockHistoryPoint]:
    safe_sym = validate_stock_symbol(symbol)
    return await svc.get_stock_history(db, safe_sym, range)


@router.post("/refresh")
async def refresh_stocks(db: Annotated[Session, Depends(get_db)]) -> dict[str, int]:
    count = await svc.refresh_all_stocks(db)
    return {"refreshed": count}
