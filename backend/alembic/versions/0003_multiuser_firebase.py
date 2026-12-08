"""multi-user isolation and firebase auth

Revision ID: 0003_multiuser_firebase
Revises: 0002_career_tracker
Create Date: 2026-12-08 11:20:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0003_multiuser_firebase"
down_revision: Union[str, None] = "0002_career_tracker"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

USER_TABLES = [
    "push_subscriptions",
    "app_settings",
    "wallets",
    "money_categories",
    "transactions",
    "monthly_budgets",
    "subscriptions",
    "saving_goals",
    "split_bills",
    "debts",
    "fixed_investments",
    "stock_watchlist",
    "calendar_events",
    "period_cycles",
    "notes",
    "ideas",
    "job_applications",
]


def upgrade() -> None:
    # 1. Update users table for Firebase Google Sign-In
    op.add_column("users", sa.Column("email", sa.String(length=255), nullable=True))
    op.add_column("users", sa.Column("firebase_uid", sa.String(length=128), nullable=True))
    op.add_column("users", sa.Column("display_name", sa.String(length=150), nullable=True))
    op.add_column("users", sa.Column("photo_url", sa.Text(), nullable=True))
    op.create_unique_constraint("uq_users_email", "users", ["email"])
    op.create_unique_constraint("uq_users_firebase_uid", "users", ["firebase_uid"])
    op.alter_column("users", "password_hash", existing_type=sa.Text(), nullable=True)

    # Ensure at least one fallback owner user exists if tables already have rows
    op.execute(
        """
        INSERT INTO users (username, password_hash)
        SELECT 'owner', NULL
        WHERE NOT EXISTS (SELECT 1 FROM users);
        """
    )

    # 2. Drop stock_price_cache FK so it becomes a global shared cache
    op.execute(
        "ALTER TABLE stock_price_cache DROP CONSTRAINT IF EXISTS stock_price_cache_symbol_fkey;"
    )

    # 3. Add user_id to all user-owned tables and backfill to min(user.id)
    for tbl in USER_TABLES:
        op.add_column(tbl, sa.Column("user_id", sa.Integer(), nullable=True))
        op.execute(f"UPDATE {tbl} SET user_id = (SELECT MIN(id) FROM users) WHERE user_id IS NULL;")
        op.alter_column(tbl, "user_id", existing_type=sa.Integer(), nullable=False)
        op.create_foreign_key(
            f"fk_{tbl}_user_id", tbl, "users", ["user_id"], ["id"], ondelete="CASCADE"
        )
        if tbl != "app_settings":
            op.create_index(f"idx_{tbl}_user", tbl, ["user_id"])

    # 4. Update app_settings primary key to (user_id, key)
    op.execute("ALTER TABLE app_settings DROP CONSTRAINT IF EXISTS app_settings_pkey;")
    op.create_primary_key("app_settings_pkey", "app_settings", ["user_id", "key"])

    # 5. Update unique constraints to be scoped per user
    op.drop_constraint("uq_money_categories_name_type", "money_categories", type_="unique")
    op.create_unique_constraint(
        "uq_money_categories_user_name_type", "money_categories", ["user_id", "name", "type"]
    )

    op.drop_constraint("uq_monthly_budgets_cat_month", "monthly_budgets", type_="unique")
    op.create_unique_constraint(
        "uq_monthly_budgets_user_cat_month",
        "monthly_budgets",
        ["user_id", "category_id", "month_year"],
    )

    op.execute("ALTER TABLE stock_watchlist DROP CONSTRAINT IF EXISTS stock_watchlist_symbol_key;")
    op.create_unique_constraint(
        "uq_stock_watchlist_user_symbol", "stock_watchlist", ["user_id", "symbol"]
    )

    op.execute("ALTER TABLE calendar_events DROP CONSTRAINT IF EXISTS calendar_events_external_uid_key;")
    op.create_unique_constraint(
        "uq_calendar_events_user_uid", "calendar_events", ["user_id", "external_uid"]
    )
    op.execute("ALTER TABLE calendar_events DROP CONSTRAINT IF EXISTS chk_calendar_events_source;")
    op.create_check_constraint(
        "chk_calendar_events_source",
        "calendar_events",
        "source IN ('yahoo', 'manual', 'holiday', 'observance')",
    )

    op.execute("ALTER TABLE period_cycles DROP CONSTRAINT IF EXISTS period_cycles_start_date_key;")
    op.create_unique_constraint(
        "uq_period_cycles_user_start", "period_cycles", ["user_id", "start_date"]
    )


def downgrade() -> None:
    op.drop_constraint("uq_period_cycles_user_start", "period_cycles", type_="unique")
    op.create_unique_constraint("period_cycles_start_date_key", "period_cycles", ["start_date"])

    op.drop_constraint("chk_calendar_events_source", "calendar_events", type_="check")
    op.execute("DELETE FROM calendar_events WHERE source NOT IN ('yahoo', 'manual')")
    op.create_check_constraint(
        "chk_calendar_events_source", "calendar_events", "source IN ('yahoo', 'manual')"
    )
    op.drop_constraint("uq_calendar_events_user_uid", "calendar_events", type_="unique")
    op.create_unique_constraint("calendar_events_external_uid_key", "calendar_events", ["external_uid"])

    op.drop_constraint("uq_stock_watchlist_user_symbol", "stock_watchlist", type_="unique")
    op.create_unique_constraint("stock_watchlist_symbol_key", "stock_watchlist", ["symbol"])

    op.drop_constraint("uq_monthly_budgets_user_cat_month", "monthly_budgets", type_="unique")
    op.create_unique_constraint(
        "uq_monthly_budgets_cat_month", "monthly_budgets", ["category_id", "month_year"]
    )

    op.drop_constraint("uq_money_categories_user_name_type", "money_categories", type_="unique")
    op.create_unique_constraint(
        "uq_money_categories_name_type", "money_categories", ["name", "type"]
    )

    op.execute("ALTER TABLE app_settings DROP CONSTRAINT IF EXISTS app_settings_pkey;")
    op.create_primary_key("app_settings_pkey", "app_settings", ["key"])

    for tbl in reversed(USER_TABLES):
        if tbl != "app_settings":
            op.drop_index(f"idx_{tbl}_user", table_name=tbl)
        op.drop_constraint(f"fk_{tbl}_user_id", tbl, type_="foreignkey")
        op.drop_column(tbl, "user_id")

    op.alter_column("users", "password_hash", existing_type=sa.Text(), nullable=False)
    op.drop_constraint("uq_users_firebase_uid", "users", type_="unique")
    op.drop_constraint("uq_users_email", "users", type_="unique")
    op.drop_column("users", "photo_url")
    op.drop_column("users", "display_name")
    op.drop_column("users", "firebase_uid")
    op.drop_column("users", "email")
