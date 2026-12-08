from datetime import UTC, date, datetime, time
from typing import Annotated
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.productivity import CalendarEvent, PeriodCycle
from app.models.system import User
from app.schemas.calendar_period import (
    CalendarEventCreate,
    CalendarEventResponse,
    CalendarEventUpdate,
    PeriodCycleCreate,
    PeriodCycleResponse,
    PeriodCycleUpdate,
    PeriodTrackerResponse,
    YahooSyncResponse,
)
from app.services.holidays_sync import sync_holidays_to_db
from app.services.period import compute_period_prediction
from app.services.yahoo_cal import sync_yahoo_calendar

JAKARTA_TZ = ZoneInfo("Asia/Jakarta")
router = APIRouter(tags=["calendar-period"], dependencies=[Depends(get_current_user)])


# --- Calendar Events ---
@router.get("/calendar/events", response_model=list[CalendarEventResponse])
def list_events(
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
    start: date | None = Query(default=None),
    end: date | None = Query(default=None),
) -> list[CalendarEvent]:
    stmt = (
        select(CalendarEvent)
        .where(CalendarEvent.user_id == current_user.id)
        .order_by(CalendarEvent.start_time.asc())
    )
    if start is not None:
        start_utc = datetime.combine(start, time.min, tzinfo=JAKARTA_TZ).astimezone(UTC)
        stmt = stmt.where(CalendarEvent.start_time >= start_utc)
    if end is not None:
        end_utc = datetime.combine(end, time.max, tzinfo=JAKARTA_TZ).astimezone(UTC)
        stmt = stmt.where(CalendarEvent.start_time <= end_utc)
    return list(db.scalars(stmt).all())


@router.post("/calendar/events", response_model=CalendarEventResponse, status_code=status.HTTP_201_CREATED)
def create_event(
    payload: CalendarEventCreate,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> CalendarEvent:
    ev = CalendarEvent(user_id=current_user.id, source="manual", **payload.model_dump())
    db.add(ev)
    db.commit()
    db.refresh(ev)
    return ev


@router.patch("/calendar/events/{event_id}", response_model=CalendarEventResponse)
def update_event(
    event_id: int,
    payload: CalendarEventUpdate,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> CalendarEvent:
    ev = db.scalar(
        select(CalendarEvent).where(CalendarEvent.id == event_id, CalendarEvent.user_id == current_user.id)
    )
    if ev is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Acara tidak ditemukan")
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(ev, k, v)
    db.commit()
    db.refresh(ev)
    return ev


@router.delete("/calendar/events/{event_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_event(
    event_id: int,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> None:
    ev = db.scalar(
        select(CalendarEvent).where(CalendarEvent.id == event_id, CalendarEvent.user_id == current_user.id)
    )
    if ev is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Acara tidak ditemukan")
    db.delete(ev)
    db.commit()


@router.post("/calendar/sync-yahoo", response_model=YahooSyncResponse)
async def sync_yahoo(
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> YahooSyncResponse:
    return await sync_yahoo_calendar(db, current_user.id)


@router.post("/calendar/seed-holidays")
async def seed_holidays(
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
    year: int | None = Query(default=None, ge=2020, le=2100),
    force: bool = Query(default=False),
) -> dict[str, int | str]:
    return await sync_holidays_to_db(db, current_user.id, year=year, force=force)


# --- Period Tracker ---
@router.get("/period/cycles", response_model=PeriodTrackerResponse)
def get_period_cycles(
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> PeriodTrackerResponse:
    cycles, prediction = compute_period_prediction(db, current_user.id)
    return PeriodTrackerResponse(
        cycles=[PeriodCycleResponse.model_validate(c) for c in cycles],
        prediction=prediction,
    )


@router.post("/period/cycles", response_model=PeriodCycleResponse, status_code=status.HTTP_201_CREATED)
def create_period_cycle(
    payload: PeriodCycleCreate,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> PeriodCycle:
    cycle = PeriodCycle(user_id=current_user.id, **payload.model_dump())
    db.add(cycle)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Tanggal mulai siklus sudah tercatat",
        ) from exc
    db.refresh(cycle)
    return cycle


@router.patch("/period/cycles/{cycle_id}", response_model=PeriodCycleResponse)
def update_period_cycle(
    cycle_id: int,
    payload: PeriodCycleUpdate,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> PeriodCycle:
    cycle = db.scalar(
        select(PeriodCycle).where(PeriodCycle.id == cycle_id, PeriodCycle.user_id == current_user.id)
    )
    if cycle is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Catatan siklus tidak ditemukan")
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(cycle, k, v)
    db.commit()
    db.refresh(cycle)
    return cycle


@router.delete("/period/cycles/{cycle_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_period_cycle(
    cycle_id: int,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> None:
    cycle = db.scalar(
        select(PeriodCycle).where(PeriodCycle.id == cycle_id, PeriodCycle.user_id == current_user.id)
    )
    if cycle is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Catatan siklus tidak ditemukan")
    db.delete(cycle)
    db.commit()
