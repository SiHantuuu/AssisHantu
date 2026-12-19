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


# Fallback Indonesian Public Holidays (SKB 3 Menteri / Projected National Holidays)
# Ensures 2026, 2027, and 2028 are ALWAYS populated even if offline or before Google ICS updates.
FALLBACK_NATIONAL_HOLIDAYS: dict[int, list[tuple[int, int, str]]] = {
    2026: [
        (1, 1, "Tahun Baru 2026 Masehi"),
        (1, 16, "Isra Mikraj Nabi Muhammad SAW"),
        (2, 17, "Tahun Baru Imlek 2577 Kongzili"),
        (3, 19, "Hari Suci Nyepi Tahun Baru Saka 1948"),
        (3, 20, "Hari Raya Idul Fitri 1447 H"),
        (3, 21, "Hari Raya Idul Fitri 1447 H (Hari Kedua)"),
        (4, 3, "Wafat Yesus Kristus"),
        (4, 5, "Kebangkitan Yesus Kristus (Paskah)"),
        (5, 1, "Hari Buruh Internasional"),
        (5, 14, "Kenaikan Yesus Kristus"),
        (5, 27, "Hari Raya Idul Adha 1447 H"),
        (5, 31, "Hari Raya Waisak 2570 BE"),
        (6, 1, "Hari Lahir Pancasila"),
        (6, 16, "Tahun Baru Islam 1448 H"),
        (8, 17, "Hari Kemerdekaan Republik Indonesia"),
        (8, 25, "Maulid Nabi Muhammad SAW"),
        (12, 25, "Hari Raya Natal"),
    ],
    2027: [
        (1, 1, "Tahun Baru 2027 Masehi"),
        (1, 6, "Isra Mikraj Nabi Muhammad SAW"),
        (2, 6, "Tahun Baru Imlek 2578 Kongzili"),
        (3, 9, "Hari Raya Idul Fitri 1448 H"),
        (3, 10, "Hari Raya Idul Fitri 1448 H (Hari Kedua)"),
        (3, 11, "Cuti Bersama Idul Fitri 1448 H"),
        (3, 12, "Cuti Bersama Idul Fitri 1448 H"),
        (3, 26, "Wafat Yesus Kristus"),
        (3, 28, "Kebangkitan Yesus Kristus (Paskah)"),
        (4, 7, "Hari Suci Nyepi Tahun Baru Saka 1949"),
        (5, 1, "Hari Buruh Internasional"),
        (5, 6, "Kenaikan Yesus Kristus"),
        (5, 16, "Hari Raya Idul Adha 1448 H"),
        (5, 20, "Hari Raya Waisak 2571 BE"),
        (6, 1, "Hari Lahir Pancasila"),
        (6, 6, "Tahun Baru Islam 1449 H"),
        (8, 15, "Maulid Nabi Muhammad SAW"),
        (8, 17, "Hari Kemerdekaan Republik Indonesia"),
        (12, 25, "Hari Raya Natal"),
        (12, 26, "Isra Mikraj Nabi Muhammad SAW (1449 H)"),
    ],
    2028: [
        (1, 1, "Tahun Baru 2028 Masehi"),
        (1, 26, "Tahun Baru Imlek 2579 Kongzili"),
        (2, 26, "Hari Raya Idul Fitri 1449 H"),
        (2, 27, "Hari Raya Idul Fitri 1449 H (Hari Kedua)"),
        (3, 26, "Hari Suci Nyepi Tahun Baru Saka 1950"),
        (4, 14, "Wafat Yesus Kristus"),
        (4, 16, "Kebangkitan Yesus Kristus (Paskah)"),
        (5, 1, "Hari Buruh Internasional"),
        (5, 5, "Hari Raya Idul Adha 1449 H"),
        (5, 9, "Hari Raya Waisak 2572 BE"),
        (5, 25, "Kenaikan Yesus Kristus"),
        (5, 25, "Tahun Baru Islam 1450 H"),
        (6, 1, "Hari Lahir Pancasila"),
        (8, 3, "Maulid Nabi Muhammad SAW"),
        (8, 17, "Hari Kemerdekaan Republik Indonesia"),
        (12, 14, "Isra Mikraj Nabi Muhammad SAW"),
        (12, 25, "Hari Raya Natal"),
    ],
}

FIXED_ANNUAL_HOLIDAYS: list[tuple[int, int, str]] = [
    (1, 1, "Tahun Baru Masehi"),
    (5, 1, "Hari Buruh Internasional"),
    (6, 1, "Hari Lahir Pancasila"),
    (8, 17, "Hari Kemerdekaan Republik Indonesia"),
    (12, 25, "Hari Raya Natal"),
]


async def sync_holidays_to_db(
    db: Session,
    user_id: int,
    year: int | None = None,
    force: bool = False,
) -> dict[str, int | str]:
    """Fetch Indonesian public holidays for target year(s) + seed curated observances into DB."""
    now_year = datetime.now(JAKARTA_TZ).year
    target_years = [year] if year is not None else [now_year, now_year + 1]

    years_to_sync: list[int] = []
    for y in target_years:
        existing_flag = db.get(AppSetting, (user_id, f"holidays_seeded_{y}"))
        if existing_flag is None or force:
            years_to_sync.append(y)

    if not years_to_sync:
        return {
            "year": year or now_year,
            "inserted_or_updated": 0,
            "status": "already_cached",
        }

    # Fetch Google Public Indonesian Holidays .ics once for all requested years
    ics_events_by_year: dict[int, list[tuple[date, str, str]]] = {y: [] for y in years_to_sync}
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
                if ev_date.year not in ics_events_by_year:
                    continue
                summary = str(comp.get("SUMMARY", "Hari Libur Nasional")).strip()
                uid = str(comp.get("UID", summary)).strip()
                ics_events_by_year[ev_date.year].append((ev_date, summary, uid))
    except Exception:
        ics_status = "fallback_local_holidays"

    count = 0
    for target_year in years_to_sync:
        # 1. Seed curated national & international observances locally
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

        # 2. Seed Indonesian National Holidays (Google ICS if available for that year, else built-in fallback)
        year_ics = ics_events_by_year.get(target_year, [])
        holiday_count = 0
        if year_ics:
            for ev_date, summary, uid in year_ics:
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
                holiday_count += 1
        else:
            fallback_list = FALLBACK_NATIONAL_HOLIDAYS.get(target_year, FIXED_ANNUAL_HOLIDAYS)
            for month, day, summary in fallback_list:
                ev_date = date(target_year, month, day)
                ext_uid = f"holiday_local_{target_year}_{month:02d}{day:02d}_{summary[:40]}"[:255]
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
                holiday_count += 1

        if holiday_count > 0:
            setting_key = f"holidays_seeded_{target_year}"
            flag_stmt = (
                pg_insert(AppSetting)
                .values(
                    user_id=user_id,
                    key=setting_key,
                    value={
                        "year": target_year,
                        "source": "ics" if year_ics else "fallback",
                        "seeded_at": datetime.now(UTC).isoformat(),
                    },
                    updated_at=datetime.now(UTC),
                )
                .on_conflict_do_update(
                    index_elements=["user_id", "key"],
                    set_={
                        "value": {
                            "year": target_year,
                            "source": "ics" if year_ics else "fallback",
                            "seeded_at": datetime.now(UTC).isoformat(),
                        },
                        "updated_at": datetime.now(UTC),
                    },
                )
            )
            db.execute(flag_stmt)

    db.commit()
    return {"year": years_to_sync[0], "inserted_or_updated": count, "status": ics_status}
