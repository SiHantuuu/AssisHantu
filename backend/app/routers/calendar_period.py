from datetime import UTC, date, datetime, time, timedelta
from typing import Annotated
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.money import Debt, SavingGoal, Subscription
from app.models.productivity import CalendarEvent, PeriodCycle
from app.models.system import User
from app.services.money_advanced import advance_subscription_date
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


def _fmt_idr(val: object) -> str:
    try:
        n = int(round(float(str(val))))
        return f"Rp{n:,}".replace(",", ".")
    except Exception:
        return "Rp0"


# --- Calendar Events ---
@router.get("/calendar/events", response_model=list[CalendarEventResponse])
def list_events(
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
    start: date | None = Query(default=None),
    end: date | None = Query(default=None),
    include_financial: bool = Query(default=True),
) -> list[CalendarEventResponse]:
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

    results = [CalendarEventResponse.model_validate(ev) for ev in db.scalars(stmt).all()]
    if not include_financial:
        return results

    today = datetime.now(JAKARTA_TZ).date()
    win_start = start or (today - timedelta(days=90))
    win_end = end or (today + timedelta(days=550))

    # 1. Project active Subscriptions across window (supports viewing current year & next year!)
    subs = db.scalars(
        select(Subscription).where(
            Subscription.user_id == current_user.id,
            Subscription.is_active.is_(True),
        )
    ).all()
    cycle_labels = {"weekly": "Mingguan", "monthly": "Bulanan", "yearly": "Tahunan"}
    for sub in subs:
        occ_date = sub.next_billing_date
        occ_idx = 0
        while occ_date <= win_end and occ_idx < 60:
            if occ_date >= win_start:
                dt_utc = datetime.combine(occ_date, time(8, 0), tzinfo=JAKARTA_TZ).astimezone(UTC)
                results.append(
                    CalendarEventResponse(
                        id=-(1_000_000 + sub.id * 100 + occ_idx),
                        external_uid=f"sub:{sub.id}",
                        source="subscription",
                        title=f"Tagihan {sub.name} ({_fmt_idr(sub.amount)})",
                        description=f"Langganan {cycle_labels.get(sub.billing_cycle, sub.billing_cycle)} • {_fmt_idr(sub.amount)}",
                        start_time=dt_utc,
                        end_time=None,
                        is_all_day=True,
                        reminder_days_before=[sub.reminder_days_before],
                        created_at=sub.created_at,
                    )
                )
            occ_date = advance_subscription_date(occ_date, sub.billing_cycle)
            occ_idx += 1

    # 2. Project unpaid / partial Debts with due_date
    debts = db.scalars(
        select(Debt).where(
            Debt.user_id == current_user.id,
            Debt.status.in_(("unpaid", "partial")),
            Debt.due_date.is_not(None),
        )
    ).all()
    for debt in debts:
        if debt.due_date is None or debt.due_date < win_start or debt.due_date > win_end:
            continue
        rem = debt.amount - debt.paid_amount
        kind = "Piutang" if debt.type == "receivable" else "Jatuh Tempo Utang"
        dt_utc = datetime.combine(debt.due_date, time(9, 0), tzinfo=JAKARTA_TZ).astimezone(UTC)
        results.append(
            CalendarEventResponse(
                id=-(2_000_000 + debt.id),
                external_uid=f"debt:{debt.id}",
                source="debt",
                title=f"{kind}: {debt.person_name} ({_fmt_idr(rem)})",
                description=debt.note or f"Sisa {kind.lower()} {_fmt_idr(rem)}",
                start_time=dt_utc,
                end_time=None,
                is_all_day=True,
                reminder_days_before=[1],
                created_at=debt.created_at,
            )
        )

    # 3. Project active Saving Goals deadlines
    goals = db.scalars(
        select(SavingGoal).where(
            SavingGoal.user_id == current_user.id,
            SavingGoal.status == "active",
        )
    ).all()
    for goal in goals:
        if goal.deadline < win_start or goal.deadline > win_end:
            continue
        rem = max(0, int(round(float(str(goal.target_amount - goal.current_amount)))))
        dt_utc = datetime.combine(goal.deadline, time(9, 0), tzinfo=JAKARTA_TZ).astimezone(UTC)
        results.append(
            CalendarEventResponse(
                id=-(3_000_000 + goal.id),
                external_uid=f"goal:{goal.id}",
                source="goal",
                title=f"Target Tabungan: {goal.name}",
                description=f"Target {_fmt_idr(goal.target_amount)} • Kurang {_fmt_idr(rem)}",
                start_time=dt_utc,
                end_time=None,
                is_all_day=True,
                reminder_days_before=[3],
                created_at=goal.created_at,
            )
        )

    results.sort(key=lambda item: item.start_time)
    return results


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
    if payload.end_date is not None and payload.end_date < payload.start_date:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Tanggal selesai tidak boleh sebelum tanggal mulai",
        )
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
    updates = payload.model_dump(exclude_unset=True)
    new_start = updates.get("start_date", cycle.start_date)
    new_end = updates.get("end_date", cycle.end_date)
    if new_end is not None and new_start is not None and new_end < new_start:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Tanggal selesai tidak boleh sebelum tanggal mulai",
        )
    for k, v in updates.items():
        setattr(cycle, k, v)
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
