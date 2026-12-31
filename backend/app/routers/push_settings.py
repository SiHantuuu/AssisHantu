from datetime import UTC, datetime
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import get_db
from app.core.security import get_current_user
from app.core.url_safety import WEB_PUSH_HOST_SUFFIXES, validate_outbound_https_url
from app.models.money import Subscription, Wallet
from app.models.productivity import StockPriceCache, StockWatchlist
from app.models.system import AppSetting, PushSubscription, User
from app.services.push import send_push_to_user

router = APIRouter(tags=["push-settings"], dependencies=[Depends(get_current_user)])

DEFAULT_FEATURE_FLAGS: dict[str, bool] = {
    "money": True,
    "stocks": True,
    "calendar": True,
    "workspace": True,
    "period_tracker": True,
    "career_tracker": True,
    "idea_vault": True,
    "money_investments": True,
    "money_split_debts": True,
    "money_goals": True,
    "money_subscriptions": True,
}

DEFAULT_NOTIFICATION_PREFS: dict[str, Any] = {
    "daily_finance_enabled": True,
    "daily_finance_time": "20:00",
    "monthly_recap_enabled": True,
    "monthly_recap_day": 1,
    "subscription_reminder_enabled": True,
    "subscription_reminder_days": 5,
    "stock_watch_enabled": True,
    "stock_move_threshold_pct": 2.0,
    "stock_daily_digest_enabled": True,
    "stock_daily_digest_time": "16:15",
    "career_job_listing_enabled": True,
    "career_email_update_enabled": True,
    "career_exclude_telegram_photo": True,
}

VALID_APP_TEMPLATES: set[str] = {
    "all_in_one",
    "finance_focus",
    "wealth_investor",
    "productivity_career",
    "daily_life",
}

DEFAULT_APP_TEMPLATE: dict[str, Any] = {
    "id": "all_in_one",
    "onboarded": False,
}


class PushKeys(BaseModel):
    p256dh: str
    auth: str


class PushSubscribeRequest(BaseModel):
    endpoint: str
    keys: PushKeys
    device_label: str | None = None


class PushTestScenarioRequest(BaseModel):
    scenario: Literal["general", "daily_finance", "subscription", "stock", "career"] = "general"


class SettingsUpdateRequest(BaseModel):
    yahoo_calendar: dict[str, Any] | None = None
    period_prefs: dict[str, Any] | None = None
    feature_flags: dict[str, bool] | None = None
    notification_prefs: dict[str, Any] | None = None
    app_template: dict[str, Any] | None = None
    user_profile: dict[str, Any] | None = None


def _fmt_idr(val: object) -> str:
    try:
        n = int(round(float(str(val))))
        return f"Rp{n:,}".replace(",", ".")
    except Exception:
        return "Rp0"


@router.get("/push/vapid-key")
def get_vapid_key() -> dict[str, str]:
    settings = get_settings()
    return {"public_key": settings.VAPID_PUBLIC_KEY}


@router.post("/push/subscribe")
def subscribe_push(
    payload: PushSubscribeRequest,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> dict[str, str]:
    safe_endpoint = validate_outbound_https_url(
        payload.endpoint,
        allowed_host_suffixes=WEB_PUSH_HOST_SUFFIXES,
        field_label="Push endpoint",
    )
    existing = db.scalar(
        select(PushSubscription).where(PushSubscription.endpoint == safe_endpoint)
    )
    if existing is not None and existing.user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Endpoint notifikasi sudah terdaftar pada akun lain",
        )

    stmt = (
        pg_insert(PushSubscription)
        .values(
            user_id=current_user.id,
            endpoint=safe_endpoint,
            p256dh=payload.keys.p256dh,
            auth=payload.keys.auth,
            device_label=(payload.device_label or "")[:100] or None,
        )
        .on_conflict_do_update(
            index_elements=["endpoint"],
            set_={
                "p256dh": payload.keys.p256dh,
                "auth": payload.keys.auth,
                "device_label": (payload.device_label or "")[:100] or None,
            },
        )
    )
    db.execute(stmt)
    db.commit()
    return {"status": "subscribed"}


@router.post("/push/test")
def test_push(
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
    payload: PushTestScenarioRequest | None = None,
) -> dict[str, int]:
    scenario = payload.scenario if payload else "general"
    ts = int(datetime.now(UTC).timestamp() * 1000)

    if scenario == "daily_finance":
        sent = send_push_to_user(
            db,
            current_user.id,
            title="Waktunya Catat Keuangan Hari Ini",
            body="Sudah catat pengeluaran & pemasukan hari ini? Ketuk tombol di bawah untuk langsung isi.",
            url="/money?action=transaction",
            tag=f"test-daily-finance-{ts}",
            actions=[
                {"action": "record_tx", "title": "Catat Transaksi"},
                {"action": "scan_receipt", "title": "Scan Struk"},
            ],
            action_urls={
                "record_tx": "/money?action=transaction",
                "scan_receipt": "/money?action=receipt",
            },
        )
        return {"sent": sent}

    if scenario == "subscription":
        sub = db.scalar(
            select(Subscription)
            .where(Subscription.user_id == current_user.id, Subscription.is_active.is_(True))
            .order_by(Subscription.next_billing_date.asc())
        )
        if sub is not None:
            wallet = db.get(Wallet, sub.wallet_id) if sub.wallet_id else None
            wallet_name = wallet.name if wallet else "Dompet Utama (mis. GoPay)"
            body = (
                f"Tagihan {sub.name} sebesar {_fmt_idr(sub.amount)} jatuh tempo {sub.next_billing_date.isoformat()}. "
                f"Yuk pastikan saldo {wallet_name} sudah cukup!"
            )
            title = f"Siapkan Saldo {wallet_name} (H-5): {sub.name}"
        else:
            title = "Pengingat Langganan H-5 (Contoh)"
            body = "Tagihan Spotify Rp55.000 jatuh tempo 5 hari lagi. Yuk isi saldo GoPay Anda sebelum auto-debit!"
        sent = send_push_to_user(
            db,
            current_user.id,
            title=title,
            body=body,
            url="/money?tab=subscriptions",
            tag=f"test-subscription-{ts}",
            actions=[
                {"action": "open_subs", "title": "Cek Langganan"},
                {"action": "topup_tx", "title": "Catat / Transfer Saldo"},
            ],
            action_urls={
                "open_subs": "/money?tab=subscriptions",
                "topup_tx": "/money?action=transaction",
            },
        )
        return {"sent": sent}

    if scenario == "stock":
        w = db.scalar(
            select(StockWatchlist)
            .where(StockWatchlist.user_id == current_user.id)
            .order_by(StockWatchlist.id.asc())
        )
        if w is not None:
            cache = db.get(StockPriceCache, w.symbol)
            price_str = _fmt_idr(cache.current_price) if cache and cache.current_price else "-"
            pct = float(cache.change_percent) if cache and cache.change_percent is not None else 0.0
            sign = "+" if pct >= 0 else ""
            title = f"Update Saham Watchlist: {w.symbol}"
            body = f"{w.symbol} saat ini di {price_str} ({sign}{pct:.2f}%). Ketuk untuk cek grafik pergerakannya."
            target_url = f"/stocks?symbol={w.symbol}"
        else:
            title = "Pantauan Saham Watchlist (Contoh)"
            body = "BBCA.JK bergerak +2.35% hari ini. Ketuk untuk cek grafik dan strategi Anda."
            target_url = "/stocks"
        sent = send_push_to_user(
            db,
            current_user.id,
            title=title,
            body=body,
            url=target_url,
            tag=f"test-stock-{ts}",
            actions=[
                {"action": "open_chart", "title": "Lihat Grafik"},
                {"action": "open_stocks", "title": "Buka Watchlist"},
            ],
            action_urls={
                "open_chart": target_url,
                "open_stocks": "/stocks",
            },
        )
        return {"sent": sent}

    if scenario == "career":
        sent = send_push_to_user(
            db,
            current_user.id,
            title="Loker Baru: Backend Engineer",
            body="PT Contoh Teknologi (Hybrid, Jakarta) dari Gmail. Ketuk untuk cek detail atau pindahkan ke Tracker.",
            url="/workspace?tab=listings",
            tag=f"test-career-{ts}",
            actions=[
                {"action": "open_listings", "title": "Lihat Loker"},
                {"action": "open_tracker", "title": "Buka Tracker"},
            ],
            action_urls={
                "open_listings": "/workspace?tab=listings",
                "open_tracker": "/workspace?tab=career",
            },
        )
        return {"sent": sent}

    sent = send_push_to_user(
        db,
        current_user.id,
        title="AssistHantu",
        body="Notifikasi Web Push interaktif aktif dan terhubung di perangkat ini!",
        url="/settings",
        tag=f"test-push-{ts}",
        actions=[
            {"action": "open_money", "title": "Catat Transaksi"},
            {"action": "open_settings", "title": "Buka Settings"},
        ],
        action_urls={
            "open_money": "/money?action=transaction",
            "open_settings": "/settings",
        },
    )
    return {"sent": sent}


@router.get("/settings")
def get_app_settings(
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> dict[str, Any]:
    rows = db.scalars(select(AppSetting).where(AppSetting.user_id == current_user.id)).all()
    data: dict[str, Any] = {r.key: r.value for r in rows}
    data["feature_flags"] = {**DEFAULT_FEATURE_FLAGS, **(data.get("feature_flags") or {})}
    data["notification_prefs"] = {
        **DEFAULT_NOTIFICATION_PREFS,
        **(data.get("notification_prefs") or {}),
    }
    raw_tpl = data.get("app_template") or {}
    tpl_id = str(raw_tpl.get("id") or "all_in_one")
    data["app_template"] = {
        "id": tpl_id if tpl_id in VALID_APP_TEMPLATES else "all_in_one",
        "onboarded": bool(raw_tpl.get("onboarded", False)),
    }
    raw_prof = data.get("user_profile") or {}
    data["user_profile"] = {
        "nickname": str(raw_prof.get("nickname") or "").strip()[:60],
        "bio": str(raw_prof.get("bio") or "").strip()[:160],
        "onboarded": bool(raw_prof.get("onboarded", False)),
    }
    return data


@router.put("/settings")
def update_app_settings(
    payload: SettingsUpdateRequest,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> dict[str, Any]:
    data = payload.model_dump(exclude_none=True)
    for key, value in data.items():
        if key == "yahoo_calendar" and isinstance(value, dict):
            raw_ics = str(value.get("ics_url") or "").strip()
            if raw_ics:
                safe_ics = validate_outbound_https_url(
                    raw_ics, field_label="Yahoo Calendar ICS URL"
                )
                value = {**value, "ics_url": safe_ics}
        elif key == "feature_flags":
            value = {**DEFAULT_FEATURE_FLAGS, **value}
        elif key == "notification_prefs":
            value = {**DEFAULT_NOTIFICATION_PREFS, **value}
        elif key == "app_template" and isinstance(value, dict):
            raw_id = str(value.get("id") or "all_in_one")
            value = {
                "id": raw_id if raw_id in VALID_APP_TEMPLATES else "all_in_one",
                "onboarded": bool(value.get("onboarded", True)),
            }
        elif key == "user_profile" and isinstance(value, dict):
            nick = str(value.get("nickname") or "").strip()[:60]
            bio = str(value.get("bio") or "").strip()[:160]
            value = {
                "nickname": nick,
                "bio": bio,
                "onboarded": bool(value.get("onboarded", True)),
            }
            if nick:
                current_user.display_name = nick
        stmt = (
            pg_insert(AppSetting)
            .values(user_id=current_user.id, key=key, value=value, updated_at=datetime.now(UTC))
            .on_conflict_do_update(
                index_elements=["user_id", "key"],
                set_={"value": value, "updated_at": datetime.now(UTC)},
            )
        )
        db.execute(stmt)
    db.commit()
    rows = db.scalars(select(AppSetting).where(AppSetting.user_id == current_user.id)).all()
    out: dict[str, Any] = {r.key: r.value for r in rows}
    out["feature_flags"] = {**DEFAULT_FEATURE_FLAGS, **(out.get("feature_flags") or {})}
    out["notification_prefs"] = {
        **DEFAULT_NOTIFICATION_PREFS,
        **(out.get("notification_prefs") or {}),
    }
    raw_out_tpl = out.get("app_template") or {}
    out_tpl_id = str(raw_out_tpl.get("id") or "all_in_one")
    out["app_template"] = {
        "id": out_tpl_id if out_tpl_id in VALID_APP_TEMPLATES else "all_in_one",
        "onboarded": bool(raw_out_tpl.get("onboarded", False)),
    }
    raw_out_prof = out.get("user_profile") or {}
    out["user_profile"] = {
        "nickname": str(raw_out_prof.get("nickname") or "").strip()[:60],
        "bio": str(raw_out_prof.get("bio") or "").strip()[:160],
        "onboarded": bool(raw_out_prof.get("onboarded", False)),
    }
    return out
