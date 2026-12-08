import asyncio
from datetime import UTC, date, datetime, timedelta
from zoneinfo import ZoneInfo

from apscheduler.schedulers.asyncio import AsyncIOScheduler
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert as pg_insert

from app.core.database import SessionLocal
from app.models.money import Subscription, Transaction
from app.models.productivity import CalendarEvent, JobApplication, StockPriceCache, StockWatchlist
from app.models.system import AppSetting, User
from app.services.period import compute_period_prediction
from app.services.push import send_push_to_user
from app.services.stocks import refresh_all_stocks
from app.services.yahoo_cal import sync_yahoo_calendar

JAKARTA_TZ = ZoneInfo("Asia/Jakarta")
scheduler = AsyncIOScheduler(timezone=JAKARTA_TZ)


def _advance_billing_date(d: date, cycle: str) -> date:
    if cycle == "weekly":
        return d + timedelta(days=7)
    if cycle == "yearly":
        try:
            return d.replace(year=d.year + 1)
        except ValueError:
            return d + timedelta(days=365)
    # monthly
    month = d.month + 1
    year = d.year + (1 if month > 12 else 0)
    month = 1 if month > 12 else month
    day = min(d.day, 28)
    return date(year, month, day)


async def job_sync_stock_prices() -> None:
    db = SessionLocal()
    try:
        await refresh_all_stocks(db)
        today = datetime.now(JAKARTA_TZ).date()
        items = db.scalars(
            select(StockWatchlist).where(StockWatchlist.alert_enabled.is_(True))
        ).all()
        for item in items:
            if item.last_alert_date == today:
                continue
            cache = db.get(StockPriceCache, item.symbol)
            if cache is None or cache.current_price is None:
                continue
            hit_buy = (
                item.target_buy_price is not None and cache.current_price <= item.target_buy_price
            )
            hit_sell = (
                item.target_sell_price is not None and cache.current_price >= item.target_sell_price
            )
            if hit_buy or hit_sell:
                action = "Target Beli" if hit_buy else "Target Jual"
                send_push_to_user(
                    db,
                    item.user_id,
                    title=f"Price Alert: {item.symbol}",
                    body=f"{action} tercapai pada harga {cache.current_price}",
                    url="/stocks",
                    tag=f"stock-{item.symbol}",
                )
                item.last_alert_date = today
        db.commit()
    finally:
        db.close()


def job_process_subscriptions() -> None:
    db = SessionLocal()
    try:
        today = datetime.now(JAKARTA_TZ).date()
        subs = db.scalars(select(Subscription).where(Subscription.is_active.is_(True))).all()
        for sub in subs:
            days_diff = (sub.next_billing_date - today).days
            if days_diff == sub.reminder_days_before and sub.last_notified_date != today:
                send_push_to_user(
                    db,
                    sub.user_id,
                    title=f"Tagihan Langganan H-{days_diff}",
                    body=f"{sub.name} jatuh tempo pada {sub.next_billing_date.isoformat()}",
                    url="/money",
                    tag=f"sub-{sub.id}",
                )
                sub.last_notified_date = today

            if sub.next_billing_date <= today and sub.auto_record_expense and sub.wallet_id:
                db.add(
                    Transaction(
                        user_id=sub.user_id,
                        type="expense",
                        amount=sub.amount,
                        wallet_id=sub.wallet_id,
                        category_id=sub.category_id,
                        note=f"Auto-debit Langganan: {sub.name}",
                    )
                )
                sub.next_billing_date = _advance_billing_date(sub.next_billing_date, sub.billing_cycle)
        db.commit()
    finally:
        db.close()


async def job_sync_yahoo_calendar() -> None:
    db = SessionLocal()
    try:
        user_ids = list(db.scalars(select(User.id)).all())
        for uid in user_ids:
            await sync_yahoo_calendar(db, uid)
    finally:
        db.close()


def job_send_calendar_reminders() -> None:
    db = SessionLocal()
    try:
        today = datetime.now(JAKARTA_TZ).date()
        events = db.scalars(select(CalendarEvent)).all()
        for ev in events:
            if ev.last_notified_date == today:
                continue
            ev_date = ev.start_time.astimezone(JAKARTA_TZ).date()
            diff = (ev_date - today).days
            if diff in (ev.reminder_days_before or [1]):
                label = "Hari Ini" if diff == 0 else f"H-{diff}"
                send_push_to_user(
                    db,
                    ev.user_id,
                    title=f"Agenda {label}: {ev.title}",
                    body=f"Tanggal {ev_date.isoformat()}",
                    url="/calendar",
                    tag=f"cal-{ev.id}",
                )
                ev.last_notified_date = today
        db.commit()
    finally:
        db.close()


def job_send_period_reminders() -> None:
    db = SessionLocal()
    try:
        today = datetime.now(JAKARTA_TZ).date()
        user_ids = list(db.scalars(select(User.id)).all())
        for uid in user_ids:
            guard = db.get(AppSetting, (uid, "last_period_notified_date"))
            if guard and isinstance(guard.value, dict) and guard.value.get("date") == today.isoformat():
                continue

            _, pred = compute_period_prediction(db, uid, today_override=today)
            if not pred.has_data:
                continue

            msg: str | None = None
            if pred.pms_window_start and (pred.pms_window_start - today).days == 2:
                msg = "Estimasi fase PMS dimulai dalam 2 hari."
            elif pred.next_period_start and (pred.next_period_start - today).days == 2:
                msg = "Estimasi hari pertama siklus berikutnya dalam 2 hari."

            if msg:
                send_push_to_user(
                    db,
                    uid,
                    title="Pengingat Siklus",
                    body=msg,
                    url="/calendar",
                    tag="period-reminder",
                )
                stmt = (
                    pg_insert(AppSetting)
                    .values(
                        user_id=uid,
                        key="last_period_notified_date",
                        value={"date": today.isoformat()},
                        updated_at=datetime.now(UTC),
                    )
                    .on_conflict_do_update(
                        index_elements=["user_id", "key"],
                        set_={"value": {"date": today.isoformat()}, "updated_at": datetime.now(UTC)},
                    )
                )
                db.execute(stmt)
        db.commit()
    finally:
        db.close()


def process_career_reminders(db, today: date | None = None) -> list[tuple[int, str]]:
    """Evaluate 7-day / 14-day follow-up milestones, H-2 deadlines, and H-1 interviews."""
    today = today or datetime.now(JAKARTA_TZ).date()
    terminal = {"accepted", "rejected", "ghosted"}
    triggered: list[tuple[int, str]] = []

    apps = db.scalars(
        select(JobApplication).where(JobApplication.application_stage.notin_(terminal))
    ).all()

    for app in apps:
        activity_date = app.last_activity_at.astimezone(JAKARTA_TZ).date()
        days_idle = (today - activity_date).days

        # 14-day milestone (2 weeks)
        if days_idle >= 14 and app.last_followup_milestone < 14:
            title = f"2 Minggu Tanpa Update: {app.company_name}"
            body = f"{app.role_title} — sudah {days_idle} hari, cek kabar HR atau perbarui status."
            send_push_to_user(db, app.user_id, title=title, body=body, url="/workspace?tab=career", tag=f"career-14d-{app.id}")
            app.last_followup_milestone = 14
            triggered.append((app.id, "14d"))
        # 7-day milestone (1 week)
        elif days_idle >= 7 and app.last_followup_milestone < 7:
            title = f"1 Minggu Tanpa Update: {app.company_name}"
            body = f"{app.role_title} — sudah {days_idle} hari belum ada kabar dari HR, cek email/WA atau follow-up!"
            send_push_to_user(db, app.user_id, title=title, body=body, url="/workspace?tab=career", tag=f"career-7d-{app.id}")
            app.last_followup_milestone = 7
            triggered.append((app.id, "7d"))

        if app.last_notified_date != today:
            if app.application_stage == "wishlist" and app.deadline_date:
                if (app.deadline_date - today).days == 2:
                    send_push_to_user(
                        db,
                        app.user_id,
                        title=f"Deadline Loker H-2: {app.company_name}",
                        body=f"{app.role_title} tutup pada {app.deadline_date.isoformat()}",
                        url="/workspace?tab=career",
                        tag=f"career-dl-{app.id}",
                    )
                    app.last_notified_date = today
                    triggered.append((app.id, "deadline"))
            elif app.next_interview_at:
                iv_date = app.next_interview_at.astimezone(JAKARTA_TZ).date()
                if (iv_date - today).days == 1:
                    send_push_to_user(
                        db,
                        app.user_id,
                        title=f"Interview Besok: {app.company_name}",
                        body=f"Posisi {app.role_title} — persiapkan diri!",
                        url="/workspace?tab=career",
                        tag=f"career-iv-{app.id}",
                    )
                    app.last_notified_date = today
                    triggered.append((app.id, "interview"))

    db.commit()
    return triggered


def job_send_career_reminders() -> None:
    db = SessionLocal()
    try:
        process_career_reminders(db)
    finally:
        db.close()


def start_scheduler() -> None:
    global scheduler
    if scheduler.running:
        return
    scheduler = AsyncIOScheduler(timezone=JAKARTA_TZ)
    scheduler.add_job(job_sync_stock_prices, "cron", day_of_week="mon-fri", hour="8-17,20-23,0-4", minute="*/15", id="sync_stock_prices", replace_existing=True)
    scheduler.add_job(job_process_subscriptions, "cron", hour=7, minute=0, id="process_subscriptions", replace_existing=True)
    scheduler.add_job(job_sync_yahoo_calendar, "cron", hour="0,6,12,18", minute=5, id="sync_yahoo_calendar", replace_existing=True)
    scheduler.add_job(job_send_calendar_reminders, "cron", hour=7, minute=30, id="send_calendar_reminders", replace_existing=True)
    scheduler.add_job(job_send_period_reminders, "cron", hour=8, minute=0, id="send_period_reminders", replace_existing=True)
    scheduler.add_job(job_send_career_reminders, "cron", hour=8, minute=30, id="send_career_reminders", replace_existing=True)
    scheduler.start()


def stop_scheduler() -> None:
    global scheduler
    if scheduler.running:
        try:
            scheduler.shutdown(wait=False)
        except RuntimeError:
            pass
    scheduler = AsyncIOScheduler(timezone=JAKARTA_TZ)
