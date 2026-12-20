import logging

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import hash_secret
from app.models.money import MoneyCategory
from app.models.system import User

logger = logging.getLogger(__name__)

DEFAULT_CATEGORIES: list[dict[str, str]] = [
    {"name": "Gaji", "type": "income", "icon": "briefcase", "color": "#10b981"},
    {"name": "Bonus", "type": "income", "icon": "gift", "color": "#34d399"},
    {"name": "Dividen & Bunga", "type": "income", "icon": "trending-up", "color": "#06b6d4"},
    {"name": "Pelunasan Piutang", "type": "income", "icon": "arrow-down-left", "color": "#3b82f6"},
    {"name": "Saldo Awal", "type": "income", "icon": "wallet", "color": "#6366f1"},
    {"name": "Lainnya", "type": "income", "icon": "plus-circle", "color": "#64748b"},
    {"name": "Makan & Minum", "type": "expense", "icon": "utensils", "color": "#f43f5e"},
    {"name": "Transportasi", "type": "expense", "icon": "car", "color": "#f59e0b"},
    {"name": "Belanja", "type": "expense", "icon": "shopping-bag", "color": "#ec4899"},
    {"name": "Tagihan & Utilitas", "type": "expense", "icon": "zap", "color": "#eab308"},
    {"name": "Langganan", "type": "expense", "icon": "repeat", "color": "#8b5cf6"},
    {"name": "Hiburan", "type": "expense", "icon": "gamepad-2", "color": "#a855f7"},
    {"name": "Kesehatan", "type": "expense", "icon": "heart-pulse", "color": "#ef4444"},
    {"name": "Bayar Utang", "type": "expense", "icon": "arrow-up-right", "color": "#f97316"},
    {"name": "Lainnya", "type": "expense", "icon": "more-horizontal", "color": "#64748b"},
]


def seed_user_categories(db: Session, user_id: int) -> None:
    """Seed default income/expense categories for a specific user idempotently."""
    rows = [{**cat, "user_id": user_id} for cat in DEFAULT_CATEGORIES]
    stmt = pg_insert(MoneyCategory).values(rows).on_conflict_do_nothing(
        index_elements=["user_id", "name", "type"]
    )
    db.execute(stmt)


def seed_initial_data(db: Session) -> None:
    """Seed initial admin user (when empty) and its default money categories."""
    settings = get_settings()

    user = db.scalar(select(User).order_by(User.id.asc()))
    if user is None:
        if settings.is_production and settings.ADMIN_PASSWORD in {"", "changeme123"}:
            logger.warning(
                "Skipping default admin seed in production because ADMIN_PASSWORD is unset or weak."
            )
            return
        user = User(
            username=settings.ADMIN_USERNAME,
            password_hash=hash_secret(settings.ADMIN_PASSWORD),
        )
        db.add(user)
        db.flush()

    seed_user_categories(db, user.id)
    db.commit()
