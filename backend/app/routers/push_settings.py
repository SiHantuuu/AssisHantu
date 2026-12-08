from datetime import UTC, datetime
from typing import Annotated, Any

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import get_db
from app.core.security import get_current_user
from app.models.system import AppSetting, PushSubscription, User
from app.services.push import send_push_to_user

router = APIRouter(tags=["push-settings"], dependencies=[Depends(get_current_user)])


class PushKeys(BaseModel):
    p256dh: str
    auth: str


class PushSubscribeRequest(BaseModel):
    endpoint: str
    keys: PushKeys
    device_label: str | None = None


class SettingsUpdateRequest(BaseModel):
    yahoo_calendar: dict[str, Any] | None = None
    usd_idr_rate: dict[str, Any] | None = None
    period_prefs: dict[str, Any] | None = None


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
    stmt = (
        pg_insert(PushSubscription)
        .values(
            user_id=current_user.id,
            endpoint=payload.endpoint,
            p256dh=payload.keys.p256dh,
            auth=payload.keys.auth,
            device_label=payload.device_label,
        )
        .on_conflict_do_update(
            index_elements=["endpoint"],
            set_={
                "user_id": current_user.id,
                "p256dh": payload.keys.p256dh,
                "auth": payload.keys.auth,
                "device_label": payload.device_label,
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
) -> dict[str, int]:
    sent = send_push_to_user(
        db,
        current_user.id,
        title="AssistHantu",
        body="Notifikasi Web Push aktif dan terhubung!",
        url="/settings",
        tag="test-push",
    )
    return {"sent": sent}


@router.get("/settings")
def get_app_settings(
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> dict[str, Any]:
    rows = db.scalars(select(AppSetting).where(AppSetting.user_id == current_user.id)).all()
    return {r.key: r.value for r in rows}


@router.put("/settings")
def update_app_settings(
    payload: SettingsUpdateRequest,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
) -> dict[str, Any]:
    data = payload.model_dump(exclude_none=True)
    for key, value in data.items():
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
    rows = db.scalars(select(AppSetting)).all()
    return {r.key: r.value for r in rows}
