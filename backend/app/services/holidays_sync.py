from datetime import UTC, date, datetime, time
from zoneinfo import ZoneInfo

import httpx
from icalendar import Calendar
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.orm import Session

from app.models.productivity import CalendarEvent
from app.models.system import AppSetting

JAKARTA_TZ = ZoneInfo("Asia/Jakarta")
INDONESIAN_HOLIDAYS_ICS = (
    "https://calendar.google.com/calendar/ical/"
    "id.indonesian%23holiday%40group.v.calendar.google.com/public/basic.ics"
)

# Curated National & International Observances (0 external API calls)
CURATED_OBSERVANCES: list[tuple[int, int, str, str]] = [
    (1, 1, "Tahun Baru Masehi", "Hari libur internasional"),
    (2, 4, "Hari Kanker Sedunia", "Peringatan kesehatan internasional"),
    (3, 8, "Hari Perempuan Internasional", "International Women's Day"),
    (3, 22, "Hari Air Sedunia", "World Water Day"),
    (4, 21, "Hari Kartini", "Peringatan nasional emansipasi wanita Indonesia"),
    (4, 22, "Hari Bumi (Earth Day)", "Peringatan lingkungan hidup internasional"),
    (5, 1, "Hari Buruh Internasional", "International Workers' Day"),
    (5, 2, "Hari Pendidikan Nasional (Hardiknas)", "Peringatan nasional Indonesia"),
    (5, 20, "Hari Kebangkitan Nasional", "Peringatan nasional Indonesia"),
    (6, 1, "Hari Lahir Pancasila", "Peringatan nasional Indonesia"),
    (6, 5, "Hari Lingkungan Hidup Sedunia", "World Environment Day"),
    (8, 17, "Hari Kemerdekaan RI", "Proklamasi Kemerdekaan Indonesia"),
    (9, 27, "Hari Pariwisata Sedunia", "World Tourism Day"),
    (10, 1, "Hari Kesaktian Pancasila", "Peringatan nasional Indonesia"),
    (10, 2, "Hari Batik Nasional", "Warisan budaya Indonesia"),
    (10, 10, "Hari Kesehatan Mental Sedunia", "World Mental Health Day"),
    (10, 24, "Hari PBB (United Nations Day)", "Peringatan internasional"),
    (10, 28, "Hari Sumpah Pemuda", "Peringatan nasional Indonesia"),
    (11, 10, "Hari Pahlawan Nasional", "Peringatan nasional Indonesia"),
    (11, 25, "Hari Guru Nasional", "Peringatan nasional Indonesia"),
    (12, 10, "Hari Hak Asasi Manusia Sedunia", "Human Rights Day"),
    (12, 22, "Hari Ibu Nasional", "Peringatan nasional Indonesia"),
]


async def sync_holidays_to_db(
    db: Session,
    user_id: int,
    year: int | None = None,
    force: bool = False,
) -> dict[str, int | str]:
    """Fetch Indonesian public holidays once per year + seed curated observances into DB."""
    target_year = year or datetime.now(JAKARTA_TZ).year
    setting_key = f"holidays_seeded_{target_year}"

    existing_flag = db.get(AppSetting, (user_id, setting_key))
    if existing_flag is not None and not force:
        return {"year": target_year, "inserted_or_updated": 0, "status": "already_cached"}

    count = 0
    # 1. Seed curated national & international observances locally (0 API calls)
    for month, day, title, desc in CURATED_OBSERVANCES:
        d = date(target_year, month, day)
        start_utc = datetime.combine(d, time.min, tzinfo=JAKARTA_TZ).astimezone(UTC)
        ext_uid = f"obs_{target_year}_{month:02d}{day:02d}"
        stmt = (
            pg_insert(CalendarEvent)
            .values(
                user_id=user_id,
                external_uid=ext_uid,
                source="observance",
                title=title,
                description=desc,
                start_time=start_utc,
                is_all_day=True,
                reminder_days_before=[0],
            )
            .on_conflict_do_update(
                constraint="uq_calendar_events_user_uid",
                set_={
                    "title": title,
                    "description": desc,
                    "start_time": start_utc,
                    "updated_at": datetime.now(UTC),
                },
            )
        )
        db.execute(stmt)
        count += 1

    # 2. Fetch Google Public Indonesian Holidays .ics (once per year)
    ics_status = "ok"
    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.get(INDONESIAN_HOLIDAYS_ICS)
            resp.raise_for_status()
            cal = Calendar.from_ical(resp.text)
            for comp in cal.walk("VEVENT"):
                dtstart = comp.get("DTSTART")
                if dtstart is None:
                    continue
                dt_val = dtstart.dt
                ev_date = dt_val.date() if isinstance(dt_val, datetime) else dt_val
                if ev_date.year != target_year:
                    continue
                summary = str(comp.get("SUMMARY", "Hari Libur Nasional")).strip()
                uid = str(comp.get("UID", summary)).strip()
                ext_uid = f"holiday_{uid}_{ev_date.isoformat()}"[:255]
                start_utc = datetime.combine(ev_date, time.min, tzinfo=JAKARTA_TZ).astimezone(UTC)
                stmt = (
                    pg_insert(CalendarEvent)
                    .values(
                        user_id=user_id,
                        external_uid=ext_uid,
                        source="holiday",
                        title=summary[:255],
                        description="Hari Libur Nasional / Cuti Bersama",
                        start_time=start_utc,
                        is_all_day=True,
                        reminder_days_before=[1],
                    )
                    .on_conflict_do_update(
                        constraint="uq_calendar_events_user_uid",
                        set_={
                            "title": summary[:255],
                            "start_time": start_utc,
                            "updated_at": datetime.now(UTC),
                        },
                    )
                )
                db.execute(stmt)
                count += 1
    except Exception:
        ics_status = "offline_observances_only"

    flag_stmt = (
        pg_insert(AppSetting)
        .values(
            user_id=user_id,
            key=setting_key,
            value={"year": target_year, "seeded_at": datetime.now(UTC).isoformat()},
            updated_at=datetime.now(UTC),
        )
        .on_conflict_do_update(
            index_elements=["user_id", "key"],
            set_={
                "value": {"year": target_year, "seeded_at": datetime.now(UTC).isoformat()},
                "updated_at": datetime.now(UTC),
            },
        )
    )
    db.execute(flag_stmt)
    db.commit()
    return {"year": target_year, "inserted_or_updated": count, "status": ics_status}
