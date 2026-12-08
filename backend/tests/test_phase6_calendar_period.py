from datetime import date, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.productivity import CalendarEvent, PeriodCycle
from app.models.system import User
from app.services.period import compute_period_prediction
from app.services.yahoo_cal import parse_ics_and_upsert


def test_period_prediction_fallback_and_average(db_session: Session) -> None:
    user = db_session.scalar(select(User))
    assert user is not None
    # 1 cycle -> fallback avg 28 days
    c1_start = date.today() - timedelta(days=14)
    db_session.add(
        PeriodCycle(user_id=user.id, start_date=c1_start, end_date=c1_start + timedelta(days=4))
    )
    db_session.commit()

    _, pred1 = compute_period_prediction(db_session, user.id, today_override=date.today())
    assert pred1.has_data is True
    assert pred1.avg_cycle_length == 28
    assert pred1.current_phase == "Ovulasi"

    # Add earlier cycle 30 days prior -> avg_cycle_length = 30
    c0_start = c1_start - timedelta(days=30)
    db_session.add(
        PeriodCycle(user_id=user.id, start_date=c0_start, end_date=c0_start + timedelta(days=4))
    )
    db_session.commit()

    _, pred2 = compute_period_prediction(db_session, user.id, today_override=date.today())
    assert pred2.avg_cycle_length == 30


def test_yahoo_ics_upsert_preserves_manual(db_session: Session) -> None:
    user = db_session.scalar(select(User))
    assert user is not None
    db_session.add(
        CalendarEvent(
            user_id=user.id,
            source="manual",
            title="Anniversary",
            start_time=f"{date.today().isoformat()}T10:00:00+07:00",
        )
    )
    db_session.commit()

    tomorrow = (date.today() + timedelta(days=1)).strftime("%Y%m%d")
    ics = f"""BEGIN:VCALENDAR
VERSION:2.0
BEGIN:VEVENT
UID:yahoo-test-123
SUMMARY:Meeting Yahoo
DTSTART:{tomorrow}T090000Z
DTEND:{tomorrow}T100000Z
END:VEVENT
END:VCALENDAR
"""
    count = parse_ics_and_upsert(db_session, user.id, ics)
    assert count == 1
    # Upsert again -> idempotent
    count2 = parse_ics_and_upsert(db_session, user.id, ics)
    assert count2 == 1

    all_events = db_session.scalars(select(CalendarEvent)).all()
    assert len(all_events) == 2
    assert any(e.source == "manual" and e.title == "Anniversary" for e in all_events)
    assert any(e.source == "yahoo" and e.title == "Meeting Yahoo" for e in all_events)
