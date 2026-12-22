import json
import logging
from pywebpush import WebPushException, webpush
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models.system import PushSubscription, User

logger = logging.getLogger(__name__)


def send_push_to_user(
    db: Session,
    user_id: int,
    title: str,
    body: str,
    url: str = "/",
    tag: str = "assisthantu-notif",
    actions: list[dict[str, str]] | None = None,
    action_urls: dict[str, str] | None = None,
) -> int:
    """Send Web Push notification to all registered devices for a specific user; auto-prune 404/410 endpoints."""
    settings = get_settings()
    if not settings.VAPID_PRIVATE_KEY or not settings.VAPID_PUBLIC_KEY:
        return 0

    subs = list(db.scalars(select(PushSubscription).where(PushSubscription.user_id == user_id)).all())
    if not subs:
        return 0

    user = db.get(User, user_id)
    claim_email = (
        f"mailto:{user.email}"
        if user is not None and user.email
        else settings.VAPID_CLAIM_EMAIL
    )

    payload_dict: dict[str, object] = {
        "title": title,
        "body": body,
        "url": url,
        "tag": tag,
    }
    if actions:
        payload_dict["actions"] = actions
    if action_urls:
        payload_dict["action_urls"] = action_urls

    payload = json.dumps(payload_dict)
    sent = 0

    for sub in subs:
        try:
            webpush(
                subscription_info={
                    "endpoint": sub.endpoint,
                    "keys": {"p256dh": sub.p256dh, "auth": sub.auth},
                },
                data=payload,
                vapid_private_key=settings.VAPID_PRIVATE_KEY,
                vapid_claims={"sub": claim_email},
                headers={"Urgency": "high"},
                ttl=3600,
            )
            sent += 1
        except WebPushException as exc:
            status_code = exc.response.status_code if exc.response is not None else None
            if status_code in (404, 410):
                db.delete(sub)
            else:
                logger.warning("Web Push failed for sub %s: %s", sub.id, exc)
        except Exception as exc:
            logger.warning("Web Push unexpected error for sub %s: %s", sub.id, exc)

    db.commit()
    return sent


def send_push_to_all(
    db: Session,
    title: str,
    body: str,
    url: str = "/",
    tag: str = "assisthantu-notif",
) -> int:
    """Send Web Push notification to all registered devices; auto-prune 404/410 endpoints."""
    settings = get_settings()
    if not settings.VAPID_PRIVATE_KEY or not settings.VAPID_PUBLIC_KEY:
        return 0

    subs = list(db.scalars(select(PushSubscription)).all())
    if not subs:
        return 0

    payload = json.dumps({"title": title, "body": body, "url": url, "tag": tag})
    sent = 0

    for sub in subs:
        try:
            webpush(
                subscription_info={
                    "endpoint": sub.endpoint,
                    "keys": {"p256dh": sub.p256dh, "auth": sub.auth},
                },
                data=payload,
                vapid_private_key=settings.VAPID_PRIVATE_KEY,
                vapid_claims={"sub": settings.VAPID_CLAIM_EMAIL},
                headers={"Urgency": "high"},
                ttl=3600,
            )
            sent += 1
        except WebPushException as exc:
            status_code = exc.response.status_code if exc.response is not None else None
            if status_code in (404, 410):
                db.delete(sub)
            else:
                logger.warning("Web Push failed for sub %s: %s", sub.id, exc)
        except Exception as exc:
            logger.warning("Web Push unexpected error for sub %s: %s", sub.id, exc)

    db.commit()
    return sent
