import logging
from datetime import UTC, date, datetime, time, timedelta
from zoneinfo import ZoneInfo

import httpx
import recurring_ical_events
from fastapi import HTTPException
from icalendar import Calendar
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.url_safety import validate_outbound_https_url
from app.models.productivity import CalendarEvent
from app.models.system import AppSetting
from app.schemas.calendar_period import YahooSyncResponse

logger = logging.getLogger(__name__)
JAKARTA_TZ = ZoneInfo("Asia/Jakarta")


def _to_utc_dt(val: date | datetime) -> tuple[datetime, bool]:
    if isinstance(val, datetime):
        if val.tzinfo is None:
            return val.replace(tzinfo=JAKARTA_TZ).astimezone(UTC), False
        return val.astimezone(UTC), False
    return datetime.combine(val, time.min, tzinfo=JAKARTA_TZ).astimezone(UTC), True


def parse_ics_and_upsert(db: Session, user_id: int, ics_text: str) -> int:
    cal = Calendar.from_ical(ics_text)
    now_jkt = datetime.now(JAKARTA_TZ).date()
    window_start = now_jkt - timedelta(days=30)
    window_end = now_jkt + timedelta(days=90)

    events = recurring_ical_events.of(cal).between(window_start, window_end)
    count = 0
    for ev in events:
        uid = str(ev.get("UID", "")).strip()
        summary = str(ev.get("SUMMARY", "Yahoo Event")).strip()
        description = str(ev.get("DESCRIPTION", "")).strip() or None
        dtstart_raw = ev.get("DTSTART")
        if dtstart_raw is None:
            continue

        start_utc, is_all_day = _to_utc_dt(dtstart_raw.dt)
        dtend_raw = ev.get("DTEND")
        end_utc: datetime | None = None
        if dtend_raw is not None:
            end_utc, _ = _to_utc_dt(dtend_raw.dt)

        ext_uid = f"{uid}_{start_utc.date().isoformat()}" if uid else f"yahoo_{summary}_{start_utc.isoformat()}"
        stmt = (
            pg_insert(CalendarEvent)
            .values(
                user_id=user_id,
                external_uid=ext_uid[:255],
                source="yahoo",
                title=summary[:255],
                description=description,
                start_time=start_utc,
                end_time=end_utc,
                is_all_day=is_all_day,
            )
            .on_conflict_do_update(
                index_elements=["user_id", "external_uid"],
                set_={
                    "title": summary[:255],
                    "description": description,
                    "start_time": start_utc,
                    "end_time": end_utc,
                    "is_all_day": is_all_day,
                    "updated_at": datetime.now(UTC),
                },
            )
        )
        db.execute(stmt)
        count += 1

    db.commit()
    return count


async def sync_yahoo_calendar(db: Session, user_id: int) -> YahooSyncResponse:
    settings = get_settings()
    cfg_row = db.get(AppSetting, (user_id, "yahoo_calendar"))
    ics_url = settings.YAHOO_CALENDAR_ICS_URL
    if cfg_row and isinstance(cfg_row.value, dict):
        ics_url = str(cfg_row.value.get("ics_url") or ics_url)

    if not ics_url:
        return YahooSyncResponse(
            synced_count=0,
            status="skipped",
            message="Yahoo Calendar ICS URL belum dikonfigurasi.",
        )

    try:
        safe_url = validate_outbound_https_url(ics_url, field_label="Yahoo Calendar ICS URL")
        async with httpx.AsyncClient(timeout=15.0, follow_redirects=False) as client:
            resp = await client.get(safe_url)
            resp.raise_for_status()
            if len(resp.content) > 5 * 1024 * 1024:
                return YahooSyncResponse(
                    synced_count=0,
                    status="error",
                    message="Ukuran file kalender ICS terlalu besar.",
                )
            ics_text = resp.text
        count = parse_ics_and_upsert(db, user_id, ics_text)
        return YahooSyncResponse(synced_count=count, status="ok")
    except HTTPException as exc:
        return YahooSyncResponse(
            synced_count=0,
            status="error",
            message=str(exc.detail),
        )
    except Exception as exc:
        logger.warning("Yahoo Calendar sync failed (%s)", type(exc).__name__)
        return YahooSyncResponse(
            synced_count=0,
            status="error",
            message="Gagal sinkronisasi Yahoo Calendar. Pastikan URL ICS HTTPS valid dan dapat diakses.",
        )
