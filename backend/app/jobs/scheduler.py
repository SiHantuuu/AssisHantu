from datetime import UTC, date, datetime, time, timedelta
from decimal import Decimal
from typing import Any
from zoneinfo import ZoneInfo

from apscheduler.schedulers.asyncio import AsyncIOScheduler
from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.orm import Session

from app.core.database import SessionLocal
from app.models.money import RecurringTransaction, Subscription, Transaction, Wallet
from app.models.productivity import CalendarEvent, JobApplication, StockPriceCache, StockWatchlist
from app.models.system import AppSetting, User
from app.routers.push_settings import DEFAULT_FEATURE_FLAGS, DEFAULT_NOTIFICATION_PREFS
from app.routers.finance_smart import advance_recurring_date
from app.services.money_advanced import advance_subscription_date
from app.services.net_worth import upsert_net_worth_snapshot
from app.services.period import compute_period_prediction
from app.services.push import send_push_to_user
from app.services.stocks import refresh_all_stocks
from app.services.yahoo_cal import sync_yahoo_calendar

JAKARTA_TZ = ZoneInfo("Asia/Jakarta")
scheduler = AsyncIOScheduler(timezone=JAKARTA_TZ)


def _fmt_idr(val: object) -> str:
    try:
        n = int(round(float(str(val))))
        return f"Rp{n:,}".replace(",", ".")
    except Exception:
        return "Rp0"


def _get_user_flags(db: Session, user_id: int) -> dict[str, bool]:
    row = db.get(AppSetting, (user_id, "feature_flags"))
    saved = row.value if row and isinstance(row.value, dict) else {}
    return {**DEFAULT_FEATURE_FLAGS, **{k: bool(v) for k, v in saved.items()}}


def _get_user_notif_prefs(db: Session, user_id: int) -> dict[str, Any]:
    row = db.get(AppSetting, (user_id, "notification_prefs"))
    saved = row.value if row and isinstance(row.value, dict) else {}
    return {**DEFAULT_NOTIFICATION_PREFS, **saved}


def _get_setting_str(db: Session, user_id: int, key: str) -> str | None:
    row = db.get(AppSetting, (user_id, key))
    if row and isinstance(row.value, dict):
        val = row.value.get("val") or row.value.get("date")
        return str(val) if val is not None else None
    return None


def _set_setting_str(db: Session, user_id: int, key: str, val: str) -> None:
    stmt = (
        pg_insert(AppSetting)
        .values(
            user_id=user_id,
            key=key,
            value={"val": val, "date": val},
            updated_at=datetime.now(UTC),
        )
        .on_conflict_do_update(
            index_elements=["user_id", "key"],
            set_={"value": {"val": val, "date": val}, "updated_at": datetime.now(UTC)},
        )
    )
    db.execute(stmt)


def _parse_hhmm(raw: str, fallback: tuple[int, int]) -> tuple[int, int]:
    try:
        parts = str(raw).strip().split(":")
        h = int(parts[0])
        m = int(parts[1])
        if 0 <= h <= 23 and 0 <= m <= 59:
            return (h, m)
    except Exception:
        pass
    return fallback


async def job_sync_stock_prices() -> None:
    db = SessionLocal()
    try:
        await refresh_all_stocks(db)
        today = datetime.now(JAKARTA_TZ).date()
        items = db.scalars(select(StockWatchlist)).all()

        flags_cache: dict[int, dict[str, bool]] = {}
        prefs_cache: dict[int, dict[str, Any]] = {}

        for item in items:
            if item.last_alert_date == today:
                continue
            flags = flags_cache.setdefault(item.user_id, _get_user_flags(db, item.user_id))
            if not flags.get("stocks", True):
                continue
            prefs = prefs_cache.setdefault(item.user_id, _get_user_notif_prefs(db, item.user_id))

            cache = db.get(StockPriceCache, item.symbol)
            if cache is None or cache.current_price is None:
                continue

            hit_buy = (
                item.alert_enabled
                and item.target_buy_price is not None
                and cache.current_price <= item.target_buy_price
            )
            hit_sell = (
                item.alert_enabled
                and item.target_sell_price is not None
                and cache.current_price >= item.target_sell_price
            )

            price_str = (
                _fmt_idr(cache.current_price)
                if (cache.currency == "IDR" or item.symbol.endswith(".JK"))
                else f"${float(cache.current_price):,.2f}"
            )
            target_url = f"/stocks?symbol={item.symbol}"

            if hit_buy or hit_sell:
                action_lbl = "Target Beli" if hit_buy else "Target Jual"
                send_push_to_user(
                    db,
                    item.user_id,
                    title=f"{action_lbl} Tercapai: {item.symbol}",
                    body=f"{item.symbol} menyentuh {price_str}. Ketuk untuk cek grafik dan ambil keputusan.",
                    url=target_url,
                    tag=f"stock-target-{item.symbol}",
                    actions=[
                        {"action": "open_chart", "title": "Lihat Grafik"},
                        {"action": "open_stocks", "title": "Buka Watchlist"},
                    ],
                    action_urls={
                        "open_chart": target_url,
                        "open_stocks": "/stocks",
                    },
                )
                item.last_alert_date = today
                continue

            # Interactive Watchlist Move Alert (for all watched stocks when stock_watch_enabled is True)
            if prefs.get("stock_watch_enabled", True) and cache.change_percent is not None:
                threshold = float(prefs.get("stock_move_threshold_pct", 2.0) or 2.0)
                pct = float(cache.change_percent)
                if threshold > 0 and abs(pct) >= threshold:
                    direction = "Naik" if pct > 0 else "Turun"
                    sign = "+" if pct > 0 else ""
                    send_push_to_user(
                        db,
                        item.user_id,
                        title=f"Saham Pantauan {direction}: {item.symbol} ({sign}{pct:.2f}%)",
                        body=f"Harga {item.symbol} saat ini {price_str}. Ketuk untuk geser grafik & cek peluang.",
                        url=target_url,
                        tag=f"stock-move-{item.symbol}",
                        actions=[
                            {"action": "open_chart", "title": "Cek Grafik"},
                            {"action": "open_stocks", "title": "Semua Watchlist"},
                        ],
                        action_urls={
                            "open_chart": target_url,
                            "open_stocks": "/stocks",
                        },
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
        flags_cache: dict[int, dict[str, bool]] = {}
        prefs_cache: dict[int, dict[str, Any]] = {}

        for sub in subs:
            flags = flags_cache.setdefault(sub.user_id, _get_user_flags(db, sub.user_id))
            prefs = prefs_cache.setdefault(sub.user_id, _get_user_notif_prefs(db, sub.user_id))

            days_diff = (sub.next_billing_date - today).days
            pref_days = int(prefs.get("subscription_reminder_days", 5) or 5)
            reminder_triggers = {pref_days, sub.reminder_days_before, 1, 0}

            wallet = (
                db.scalar(
                    select(Wallet).where(Wallet.id == sub.wallet_id, Wallet.user_id == sub.user_id)
                )
                if sub.wallet_id
                else None
            )

            if (
                flags.get("money", True)
                and flags.get("money_subscriptions", True)
                and prefs.get("subscription_reminder_enabled", True)
                and days_diff in reminder_triggers
                and days_diff >= 0
                and sub.last_notified_date != today
            ):
                due_lbl = "Hari Ini" if days_diff == 0 else f"H-{days_diff}"
                amt_str = _fmt_idr(sub.amount)

                if wallet is not None:
                    bal = Decimal(wallet.balance)
                    shortfall = sub.amount - bal
                    if shortfall > 0:
                        title = f"Isi Saldo {wallet.name} ({due_lbl}): {sub.name}"
                        body = (
                            f"Tagihan {sub.name} {amt_str} jatuh tempo {sub.next_billing_date.isoformat()}. "
                            f"Saldo {wallet.name} saat ini {_fmt_idr(bal)} (kurang {_fmt_idr(shortfall)}), "
                            f"yuk isi dulu agar tidak gagal!"
                        )
                    else:
                        title = f"Tagihan Langganan {due_lbl}: {sub.name}"
                        body = (
                            f"Tagihan {amt_str} jatuh tempo {sub.next_billing_date.isoformat()} "
                            f"dari {wallet.name}. Saldo saat ini aman ({_fmt_idr(bal)})."
                        )
                else:
                    title = f"Tagihan Langganan {due_lbl}: {sub.name}"
                    body = (
                        f"Siapkan dana {amt_str} sebelum {sub.next_billing_date.isoformat()} "
                        f"ke dompet pembayaran Anda."
                    )

                send_push_to_user(
                    db,
                    sub.user_id,
                    title=title,
                    body=body,
                    url="/money?tab=subscriptions",
                    tag=f"sub-{sub.id}-{days_diff}",
                    actions=[
                        {"action": "open_subs", "title": "Cek & Bayar"},
                        {"action": "topup_tx", "title": "Catat / Transfer Saldo"},
                    ],
                    action_urls={
                        "open_subs": "/money?tab=subscriptions",
                        "topup_tx": "/money?action=transaction",
                    },
                )
                sub.last_notified_date = today

            if sub.next_billing_date <= today and sub.auto_record_expense and wallet is not None:
                db.add(
                    Transaction(
                        user_id=sub.user_id,
                        type="expense",
                        amount=sub.amount,
                        wallet_id=wallet.id,
                        category_id=sub.category_id,
                        note=f"Auto-debit Langganan: {sub.name}",
                    )
                )
                sub.next_billing_date = advance_subscription_date(
                    sub.next_billing_date, sub.billing_cycle
                )
        db.commit()
    finally:
        db.close()


def job_send_scheduled_interactive_reminders() -> None:
    """Runs every 5 minutes (WIB) to fire user-configured daily finance, monthly recap, and stock digest alerts."""
    db = SessionLocal()
    try:
        now = datetime.now(JAKARTA_TZ)
        today = now.date()
        today_iso = today.isoformat()
        month_key = today.strftime("%Y-%m")
        now_mins = now.hour * 60 + now.minute

        user_ids = list(db.scalars(select(User.id)).all())
        for uid in user_ids:
            flags = _get_user_flags(db, uid)
            prefs = _get_user_notif_prefs(db, uid)

            # 1. Daily Finance Check-In Reminder at User's Chosen Time
            if flags.get("money", True) and prefs.get("daily_finance_enabled", True):
                h, m = _parse_hhmm(str(prefs.get("daily_finance_time", "20:00")), (20, 0))
                target_mins = h * 60 + m
                if now_mins >= target_mins and _get_setting_str(db, uid, "last_daily_finance_notif") != today_iso:
                    day_start_utc = datetime.combine(today, time.min, tzinfo=JAKARTA_TZ).astimezone(UTC)
                    day_end_utc = datetime.combine(today, time.max, tzinfo=JAKARTA_TZ).astimezone(UTC)
                    today_txs = db.scalars(
                        select(Transaction).where(
                            Transaction.user_id == uid,
                            Transaction.transaction_date >= day_start_utc,
                            Transaction.transaction_date <= day_end_utc,
                        )
                    ).all()

                    if not today_txs:
                        title = "Yuk Catat Pengeluaran & Pemasukan Hari Ini"
                        body = "Belum ada transaksi tercatat hari ini. Luangkan 10 detik agar arus kas tetap rapi!"
                    else:
                        exp_sum = sum(
                            (t.amount + t.admin_fee for t in today_txs if t.type == "expense"),
                            Decimal("0"),
                        )
                        inc_sum = sum(
                            (t.amount for t in today_txs if t.type == "income"),
                            Decimal("0"),
                        )
                        title = f"Cek Catatan Harian ({len(today_txs)} transaksi)"
                        body = (
                            f"Hari ini: Keluar {_fmt_idr(exp_sum)}, Masuk {_fmt_idr(inc_sum)}. "
                            f"Ada jajan atau struk yang belum dicatat?"
                        )

                    send_push_to_user(
                        db,
                        uid,
                        title=title,
                        body=body,
                        url="/money?action=transaction",
                        tag=f"daily-finance-{today_iso}",
                        actions=[
                            {"action": "record_tx", "title": "Catat Transaksi"},
                            {"action": "scan_receipt", "title": "Scan Struk"},
                        ],
                        action_urls={
                            "record_tx": "/money?action=transaction",
                            "scan_receipt": "/money?action=receipt",
                        },
                    )
                    _set_setting_str(db, uid, "last_daily_finance_notif", today_iso)

            # 2. Monthly Budget & Cashflow Recap Reminder
            if flags.get("money", True) and prefs.get("monthly_recap_enabled", True):
                recap_day = max(1, min(28, int(prefs.get("monthly_recap_day", 1) or 1)))
                if (
                    today.day == recap_day
                    and now.hour >= 9
                    and _get_setting_str(db, uid, "last_monthly_recap_notif") != month_key
                ):
                    prev_end = date(today.year, today.month, 1) - timedelta(days=1)
                    prev_start = date(prev_end.year, prev_end.month, 1)
                    p_start_utc = datetime.combine(prev_start, time.min, tzinfo=JAKARTA_TZ).astimezone(UTC)
                    p_end_utc = datetime.combine(prev_end, time.max, tzinfo=JAKARTA_TZ).astimezone(UTC)

                    prev_inc = db.scalar(
                        select(func.coalesce(func.sum(Transaction.amount), 0)).where(
                            Transaction.user_id == uid,
                            Transaction.type == "income",
                            Transaction.transaction_date >= p_start_utc,
                            Transaction.transaction_date <= p_end_utc,
                        )
                    ) or Decimal("0")
                    prev_exp = db.scalar(
                        select(func.coalesce(func.sum(Transaction.amount + Transaction.admin_fee), 0)).where(
                            Transaction.user_id == uid,
                            Transaction.type == "expense",
                            Transaction.transaction_date >= p_start_utc,
                            Transaction.transaction_date <= p_end_utc,
                        )
                    ) or Decimal("0")

                    send_push_to_user(
                        db,
                        uid,
                        title="Saatnya Atur Budget & Rekap Bulanan",
                        body=(
                            f"Bulan lalu: Masuk {_fmt_idr(prev_inc)}, Keluar {_fmt_idr(prev_exp)}. "
                            f"Yuk siapkan batas budget bulan ini!"
                        ),
                        url="/money?tab=budgets",
                        tag=f"monthly-recap-{month_key}",
                        actions=[
                            {"action": "open_budgets", "title": "Atur Budget"},
                            {"action": "open_reports", "title": "Lihat Laporan"},
                        ],
                        action_urls={
                            "open_budgets": "/money?tab=budgets",
                            "open_reports": "/money?tab=reports",
                        },
                    )
                    _set_setting_str(db, uid, "last_monthly_recap_notif", month_key)

            # 3. Stock Watchlist Daily Digest (Weekdays after market close)
            if (
                flags.get("stocks", True)
                and prefs.get("stock_daily_digest_enabled", True)
                and today.weekday() < 5
            ):
                sh, sm = _parse_hhmm(str(prefs.get("stock_daily_digest_time", "16:15")), (16, 15))
                stock_mins = sh * 60 + sm
                if now_mins >= stock_mins and _get_setting_str(db, uid, "last_stock_digest_notif") != today_iso:
                    watched = db.scalars(
                        select(StockWatchlist).where(StockWatchlist.user_id == uid)
                    ).all()
                    if watched:
                        snippets: list[tuple[float, str, str]] = []
                        for w in watched:
                            c = db.get(StockPriceCache, w.symbol)
                            if c is not None and c.change_percent is not None:
                                pct = float(c.change_percent)
                                sign = "+" if pct >= 0 else ""
                                snippets.append((abs(pct), w.symbol, f"{w.symbol} {sign}{pct:.2f}%"))
                        if snippets:
                            snippets.sort(key=lambda x: x[0], reverse=True)
                            top_sym = snippets[0][1]
                            summary_line = ", ".join(s[2] for s in snippets[:4])
                            send_push_to_user(
                                db,
                                uid,
                                title=f"Ringkasan Saham Watchlist ({len(watched)} emiten)",
                                body=f"Pergerakan hari ini: {summary_line}. Ketuk untuk analisis grafik.",
                                url=f"/stocks?symbol={top_sym}",
                                tag=f"stock-digest-{today_iso}",
                                actions=[
                                    {"action": "open_top", "title": f"Grafik {top_sym}"},
                                    {"action": "open_stocks", "title": "Semua Watchlist"},
                                ],
                                action_urls={
                                    "open_top": f"/stocks?symbol={top_sym}",
                                    "open_stocks": "/stocks",
                                },
                            )
                            _set_setting_str(db, uid, "last_stock_digest_notif", today_iso)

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
        flags_cache: dict[int, dict[str, bool]] = {}
        for ev in events:
            if ev.last_notified_date == today:
                continue
            flags = flags_cache.setdefault(ev.user_id, _get_user_flags(db, ev.user_id))
            if not flags.get("calendar", True):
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
                    url=f"/calendar?date={ev_date.isoformat()}",
                    tag=f"cal-{ev.id}",
                    actions=[{"action": "open_cal", "title": "Lihat Kalender"}],
                    action_urls={"open_cal": f"/calendar?date={ev_date.isoformat()}"},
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
            flags = _get_user_flags(db, uid)
            if not flags.get("calendar", True) or not flags.get("period_tracker", True):
                continue
            if _get_setting_str(db, uid, "last_period_notified_date") == today.isoformat():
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
                    actions=[{"action": "open_cal", "title": "Buka Kalender"}],
                    action_urls={"open_cal": "/calendar"},
                )
                _set_setting_str(db, uid, "last_period_notified_date", today.isoformat())
        db.commit()
    finally:
        db.close()


def process_career_reminders(db: Session, today: date | None = None) -> list[tuple[int, str]]:
    """Evaluate 7-day / 14-day follow-up milestones, H-2 deadlines, and H-1 interviews."""
    today = today or datetime.now(JAKARTA_TZ).date()
    terminal = {"accepted", "rejected", "ghosted"}
    triggered: list[tuple[int, str]] = []
    flags_cache: dict[int, dict[str, bool]] = {}

    apps = db.scalars(
        select(JobApplication).where(JobApplication.application_stage.notin_(terminal))
    ).all()

    for app in apps:
        flags = flags_cache.setdefault(app.user_id, _get_user_flags(db, app.user_id))
        if not flags.get("workspace", True) or not flags.get("career_tracker", True):
            continue

        activity_date = app.last_activity_at.astimezone(JAKARTA_TZ).date()
        days_idle = (today - activity_date).days

        if days_idle >= 14 and app.last_followup_milestone < 14:
            title = f"2 Minggu Tanpa Update: {app.company_name}"
            body = f"{app.role_title}: sudah {days_idle} hari, cek kabar HR atau perbarui status."
            send_push_to_user(
                db,
                app.user_id,
                title=title,
                body=body,
                url="/workspace?tab=career",
                tag=f"career-14d-{app.id}",
                actions=[{"action": "open_career", "title": "Update Status"}],
                action_urls={"open_career": "/workspace?tab=career"},
            )
            app.last_followup_milestone = 14
            triggered.append((app.id, "14d"))
        elif days_idle >= 7 and app.last_followup_milestone < 7:
            title = f"1 Minggu Tanpa Update: {app.company_name}"
            body = f"{app.role_title}: sudah {days_idle} hari belum ada kabar dari HR, cek email/WA atau follow-up!"
            send_push_to_user(
                db,
                app.user_id,
                title=title,
                body=body,
                url="/workspace?tab=career",
                tag=f"career-7d-{app.id}",
                actions=[{"action": "open_career", "title": "Cek Lamaran"}],
                action_urls={"open_career": "/workspace?tab=career"},
            )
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
                        actions=[{"action": "open_career", "title": "Lihat Loker"}],
                        action_urls={"open_career": "/workspace?tab=career"},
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
                        body=f"Posisi {app.role_title}, persiapkan diri Anda!",
                        url="/workspace?tab=career",
                        tag=f"career-iv-{app.id}",
                        actions=[{"action": "open_career", "title": "Detail Interview"}],
                        action_urls={"open_career": "/workspace?tab=career"},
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


def job_snapshot_net_worth() -> None:
    db = SessionLocal()
    try:
        today = datetime.now(JAKARTA_TZ).date()
        users = db.scalars(select(User)).all()
        for user in users:
            try:
                upsert_net_worth_snapshot(db, user.id, today)
            except Exception:
                db.rollback()
    finally:
        db.close()


def job_process_recurring_transactions() -> None:
    db = SessionLocal()
    try:
        today = datetime.now(JAKARTA_TZ).date()
        recs = db.scalars(
            select(RecurringTransaction).where(
                RecurringTransaction.is_active.is_(True),
                RecurringTransaction.next_run_date <= today,
            )
        ).all()
        for rec in recs:
            wallet = db.scalar(
                select(Wallet).where(Wallet.id == rec.wallet_id, Wallet.user_id == rec.user_id)
            )
            if wallet is None:
                continue
            if rec.execution_mode == "auto":
                db.add(
                    Transaction(
                        user_id=rec.user_id,
                        type=rec.type,
                        amount=rec.amount,
                        wallet_id=wallet.id,
                        category_id=rec.category_id,
                        note=f"[Rutin] {rec.note}",
                    )
                )
                rec.next_run_date = advance_recurring_date(rec.next_run_date, rec.frequency)
            elif rec.last_notified_date != today:
                send_push_to_user(
                    db,
                    rec.user_id,
                    title=f"Transaksi Rutin Jatuh Tempo: {rec.note}",
                    body=f"{_fmt_idr(rec.amount)} ({wallet.name}). Ketuk untuk catat sekarang.",
                    url="/money?tab=transactions",
                    tag=f"rec-{rec.id}-{today.isoformat()}",
                    actions=[{"action": "open_tx", "title": "Catat Sekarang"}],
                    action_urls={"open_tx": "/money?tab=transactions"},
                )
                rec.last_notified_date = today
        db.commit()
    finally:
        db.close()


def start_scheduler() -> None:
    global scheduler
    if scheduler.running:
        return
    scheduler = AsyncIOScheduler(timezone=JAKARTA_TZ)
    scheduler.add_job(
        job_sync_stock_prices,
        "cron",
        day_of_week="mon-fri",
        hour="8-17,20-23,0-4",
        minute="*/15",
        id="sync_stock_prices",
        replace_existing=True,
    )
    scheduler.add_job(
        job_process_subscriptions,
        "cron",
        hour="7,18",
        minute=0,
        id="process_subscriptions",
        replace_existing=True,
    )
    scheduler.add_job(
        job_send_scheduled_interactive_reminders,
        "cron",
        minute="*/5",
        id="scheduled_interactive_reminders",
        replace_existing=True,
    )
    scheduler.add_job(
        job_sync_yahoo_calendar,
        "cron",
        hour="0,6,12,18",
        minute=5,
        id="sync_yahoo_calendar",
        replace_existing=True,
    )
    scheduler.add_job(
        job_send_calendar_reminders,
        "cron",
        hour=7,
        minute=30,
        id="send_calendar_reminders",
        replace_existing=True,
    )
    scheduler.add_job(
        job_send_period_reminders,
        "cron",
        hour=8,
        minute=0,
        id="send_period_reminders",
        replace_existing=True,
    )
    scheduler.add_job(
        job_send_career_reminders,
        "cron",
        hour=8,
        minute=30,
        id="send_career_reminders",
        replace_existing=True,
    )
    scheduler.add_job(
        job_snapshot_net_worth,
        "cron",
        hour=23,
        minute=55,
        id="snapshot_net_worth",
        replace_existing=True,
    )
    scheduler.add_job(
        job_process_recurring_transactions,
        "cron",
        hour=7,
        minute=5,
        id="process_recurring_transactions",
        replace_existing=True,
    )
    scheduler.start()


def stop_scheduler() -> None:
    global scheduler
    if scheduler.running:
        try:
            scheduler.shutdown(wait=False)
        except RuntimeError:
            pass
    scheduler = AsyncIOScheduler(timezone=JAKARTA_TZ)
