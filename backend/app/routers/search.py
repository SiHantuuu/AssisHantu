from typing import Annotated, Any

from fastapi import APIRouter, Depends, Query
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.money import Transaction
from app.models.productivity import (
    CalendarEvent,
    Idea,
    JobApplication,
    JobListing,
    Note,
    StockWatchlist,
)
from app.models.system import User

router = APIRouter(prefix="/search", tags=["search"], dependencies=[Depends(get_current_user)])


@router.get("")
def global_search(
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
    q: str = Query(min_length=1, max_length=120),
    limit: int = Query(default=5, ge=1, le=20),
) -> dict[str, Any]:
    needle = q.strip()
    if not needle:
        return {"query": "", "items": []}
    pattern = f"%{needle}%"

    results: list[dict[str, Any]] = []

    txs = db.scalars(
        select(Transaction)
        .where(
            Transaction.user_id == current_user.id,
            or_(Transaction.note.ilike(pattern), Transaction.location_name.ilike(pattern)),
        )
        .order_by(Transaction.transaction_date.desc())
        .limit(limit)
    ).all()
    for tx in txs:
        results.append(
            {
                "type": "transaction",
                "id": tx.id,
                "title": tx.note or tx.location_name or f"Transaksi ({tx.type})",
                "subtitle": f"{tx.type.title()} • Rp{int(round(float(tx.amount))):,}".replace(",", "."),
                "url": "/money?tab=transactions",
            }
        )

    notes = db.scalars(
        select(Note)
        .where(
            Note.user_id == current_user.id,
            or_(Note.title.ilike(pattern), Note.content.ilike(pattern)),
        )
        .order_by(Note.updated_at.desc())
        .limit(limit)
    ).all()
    for n in notes:
        results.append(
            {
                "type": "note",
                "id": n.id,
                "title": n.title,
                "subtitle": (n.content or "")[:80],
                "url": "/workspace?tab=notes",
            }
        )

    ideas = db.scalars(
        select(Idea)
        .where(
            Idea.user_id == current_user.id,
            or_(Idea.title.ilike(pattern), Idea.description.ilike(pattern)),
        )
        .order_by(Idea.updated_at.desc())
        .limit(limit)
    ).all()
    for idea in ideas:
        results.append(
            {
                "type": "idea",
                "id": idea.id,
                "title": idea.title,
                "subtitle": f"Status: {idea.status} • Prioritas: {idea.priority}",
                "url": "/workspace?tab=ideas",
            }
        )

    apps = db.scalars(
        select(JobApplication)
        .where(
            JobApplication.user_id == current_user.id,
            or_(
                JobApplication.company_name.ilike(pattern),
                JobApplication.role_title.ilike(pattern),
                JobApplication.notes.ilike(pattern),
            ),
        )
        .order_by(JobApplication.last_activity_at.desc())
        .limit(limit)
    ).all()
    for app in apps:
        results.append(
            {
                "type": "career",
                "id": app.id,
                "title": f"{app.role_title} - {app.company_name}",
                "subtitle": f"Tahap: {app.application_stage}",
                "url": "/workspace?tab=career",
            }
        )

    listings = db.scalars(
        select(JobListing)
        .where(
            JobListing.user_id == current_user.id,
            or_(
                JobListing.company_name.ilike(pattern),
                JobListing.role_title.ilike(pattern),
                JobListing.notes.ilike(pattern),
            ),
        )
        .order_by(JobListing.created_at.desc())
        .limit(limit)
    ).all()
    for item in listings:
        results.append(
            {
                "type": "job_listing",
                "id": item.id,
                "title": f"{item.role_title} - {item.company_name}",
                "subtitle": f"List Loker ({item.status})",
                "url": "/workspace?tab=listings",
            }
        )

    events = db.scalars(
        select(CalendarEvent)
        .where(
            CalendarEvent.user_id == current_user.id,
            or_(CalendarEvent.title.ilike(pattern), CalendarEvent.description.ilike(pattern)),
        )
        .order_by(CalendarEvent.start_time.desc())
        .limit(limit)
    ).all()
    for ev in events:
        results.append(
            {
                "type": "event",
                "id": ev.id,
                "title": ev.title,
                "subtitle": ev.start_time.date().isoformat(),
                "url": f"/calendar?date={ev.start_time.date().isoformat()}",
            }
        )

    stocks = db.scalars(
        select(StockWatchlist)
        .where(
            StockWatchlist.user_id == current_user.id,
            or_(
                StockWatchlist.symbol.ilike(pattern),
                StockWatchlist.display_name.ilike(pattern),
            ),
        )
        .order_by(StockWatchlist.id.asc())
        .limit(limit)
    ).all()
    for s in stocks:
        results.append(
            {
                "type": "stock",
                "id": s.id,
                "title": s.symbol,
                "subtitle": s.display_name or "Watchlist Saham",
                "url": f"/stocks?symbol={s.symbol}",
            }
        )

    return {"query": needle, "items": results}
