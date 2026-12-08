"""initial schema and wallet balance trigger

Revision ID: 0001_initial
Revises:
Create Date: 2026-12-07 06:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = "0001_initial"
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "users",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("username", sa.String(length=50), nullable=False, unique=True),
        sa.Column("password_hash", sa.Text(), nullable=False),
        sa.Column("pin_hash", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("NOW()"), nullable=False),
    )

    op.create_table(
        "push_subscriptions",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("endpoint", sa.Text(), nullable=False, unique=True),
        sa.Column("p256dh", sa.Text(), nullable=False),
        sa.Column("auth", sa.Text(), nullable=False),
        sa.Column("device_label", sa.String(length=100), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("NOW()"), nullable=False),
    )

    op.create_table(
        "app_settings",
        sa.Column("key", sa.String(length=100), primary_key=True),
        sa.Column("value", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("NOW()"), nullable=False),
    )

    op.create_table(
        "wallets",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("name", sa.String(length=100), nullable=False),
        sa.Column("type", sa.String(length=30), nullable=False),
        sa.Column("balance", sa.Numeric(precision=15, scale=2), server_default="0", nullable=False),
        sa.Column("color", sa.String(length=20), nullable=True),
        sa.Column("icon", sa.String(length=50), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("NOW()"), nullable=False),
        sa.CheckConstraint("type IN ('bank', 'ewallet', 'cash')", name="chk_wallets_type"),
    )

    op.create_table(
        "money_categories",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("name", sa.String(length=100), nullable=False),
        sa.Column("type", sa.String(length=20), nullable=False),
        sa.Column("icon", sa.String(length=50), nullable=True),
        sa.Column("color", sa.String(length=20), nullable=True),
        sa.CheckConstraint("type IN ('income', 'expense')", name="chk_money_categories_type"),
        sa.UniqueConstraint("name", "type", name="uq_money_categories_name_type"),
    )

    op.create_table(
        "transactions",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("type", sa.String(length=20), nullable=False),
        sa.Column("amount", sa.Numeric(precision=15, scale=2), nullable=False),
        sa.Column("admin_fee", sa.Numeric(precision=15, scale=2), server_default="0", nullable=False),
        sa.Column("wallet_id", sa.Integer(), sa.ForeignKey("wallets.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("target_wallet_id", sa.Integer(), sa.ForeignKey("wallets.id", ondelete="RESTRICT"), nullable=True),
        sa.Column("category_id", sa.Integer(), sa.ForeignKey("money_categories.id", ondelete="SET NULL"), nullable=True),
        sa.Column("is_recurring_salary", sa.Boolean(), server_default="false", nullable=False),
        sa.Column("transaction_date", sa.DateTime(timezone=True), server_default=sa.text("NOW()"), nullable=False),
        sa.Column("note", sa.Text(), nullable=True),
        sa.Column("location_name", sa.String(length=150), nullable=True),
        sa.Column("latitude", sa.Numeric(precision=9, scale=6), nullable=True),
        sa.Column("longitude", sa.Numeric(precision=9, scale=6), nullable=True),
        sa.Column("receipt_image_url", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("NOW()"), nullable=False),
        sa.CheckConstraint("type IN ('income', 'expense', 'transfer')", name="chk_transactions_type"),
        sa.CheckConstraint("amount > 0", name="chk_transactions_amount"),
        sa.CheckConstraint("admin_fee >= 0", name="chk_transactions_admin_fee"),
        sa.CheckConstraint(
            "(type = 'transfer' AND target_wallet_id IS NOT NULL AND target_wallet_id <> wallet_id) "
            "OR (type <> 'transfer' AND target_wallet_id IS NULL)",
            name="chk_transfer_target",
        ),
    )
    op.create_index("idx_transactions_date", "transactions", [sa.text("transaction_date DESC")])
    op.create_index("idx_transactions_wallet", "transactions", ["wallet_id"])
    op.create_index("idx_transactions_category", "transactions", ["category_id"])

    op.create_table(
        "monthly_budgets",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("category_id", sa.Integer(), sa.ForeignKey("money_categories.id", ondelete="CASCADE"), nullable=False),
        sa.Column("month_year", sa.String(length=7), nullable=False),
        sa.Column("limit_amount", sa.Numeric(precision=15, scale=2), nullable=False),
        sa.CheckConstraint("limit_amount > 0", name="chk_monthly_budgets_limit"),
        sa.UniqueConstraint("category_id", "month_year", name="uq_monthly_budgets_cat_month"),
    )

    op.create_table(
        "subscriptions",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("name", sa.String(length=120), nullable=False),
        sa.Column("amount", sa.Numeric(precision=15, scale=2), nullable=False),
        sa.Column("billing_cycle", sa.String(length=20), nullable=False),
        sa.Column("next_billing_date", sa.Date(), nullable=False),
        sa.Column("wallet_id", sa.Integer(), sa.ForeignKey("wallets.id", ondelete="SET NULL"), nullable=True),
        sa.Column("category_id", sa.Integer(), sa.ForeignKey("money_categories.id", ondelete="SET NULL"), nullable=True),
        sa.Column("is_active", sa.Boolean(), server_default="true", nullable=False),
        sa.Column("auto_record_expense", sa.Boolean(), server_default="true", nullable=False),
        sa.Column("reminder_days_before", sa.Integer(), server_default="2", nullable=False),
        sa.Column("last_notified_date", sa.Date(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("NOW()"), nullable=False),
        sa.CheckConstraint("amount > 0", name="chk_subscriptions_amount"),
        sa.CheckConstraint("billing_cycle IN ('weekly', 'monthly', 'yearly')", name="chk_subscriptions_cycle"),
    )

    op.create_table(
        "saving_goals",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("name", sa.String(length=150), nullable=False),
        sa.Column("target_amount", sa.Numeric(precision=15, scale=2), nullable=False),
        sa.Column("current_amount", sa.Numeric(precision=15, scale=2), server_default="0", nullable=False),
        sa.Column("deadline", sa.Date(), nullable=False),
        sa.Column("status", sa.String(length=20), server_default="active", nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("NOW()"), nullable=False),
        sa.CheckConstraint("target_amount > 0", name="chk_saving_goals_target"),
        sa.CheckConstraint("current_amount >= 0", name="chk_saving_goals_current"),
        sa.CheckConstraint("status IN ('active', 'achieved', 'paused')", name="chk_saving_goals_status"),
    )

    op.create_table(
        "split_bills",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("title", sa.String(length=150), nullable=False),
        sa.Column("total_amount", sa.Numeric(precision=15, scale=2), nullable=False),
        sa.Column("tax_and_fee", sa.Numeric(precision=15, scale=2), server_default="0", nullable=False),
        sa.Column("paid_by_wallet_id", sa.Integer(), sa.ForeignKey("wallets.id", ondelete="SET NULL"), nullable=True),
        sa.Column("transaction_id", sa.Integer(), sa.ForeignKey("transactions.id", ondelete="SET NULL"), nullable=True),
        sa.Column("bill_date", sa.Date(), server_default=sa.text("CURRENT_DATE"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("NOW()"), nullable=False),
        sa.CheckConstraint("total_amount > 0", name="chk_split_bills_total"),
        sa.CheckConstraint("tax_and_fee >= 0", name="chk_split_bills_tax_fee"),
    )

    op.create_table(
        "split_bill_items",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("split_bill_id", sa.Integer(), sa.ForeignKey("split_bills.id", ondelete="CASCADE"), nullable=False),
        sa.Column("item_name", sa.String(length=150), nullable=False),
        sa.Column("price", sa.Numeric(precision=15, scale=2), nullable=False),
        sa.Column("assigned_to", sa.String(length=100), nullable=False),
        sa.CheckConstraint("price >= 0", name="chk_split_bill_items_price"),
    )

    op.create_table(
        "debts",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("type", sa.String(length=20), nullable=False),
        sa.Column("person_name", sa.String(length=100), nullable=False),
        sa.Column("amount", sa.Numeric(precision=15, scale=2), nullable=False),
        sa.Column("paid_amount", sa.Numeric(precision=15, scale=2), server_default="0", nullable=False),
        sa.Column("status", sa.String(length=20), server_default="unpaid", nullable=False),
        sa.Column("due_date", sa.Date(), nullable=True),
        sa.Column("split_bill_id", sa.Integer(), sa.ForeignKey("split_bills.id", ondelete="CASCADE"), nullable=True),
        sa.Column("note", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("NOW()"), nullable=False),
        sa.CheckConstraint("type IN ('receivable', 'payable')", name="chk_debts_type"),
        sa.CheckConstraint("amount > 0", name="chk_debts_amount"),
        sa.CheckConstraint("paid_amount >= 0", name="chk_debts_paid"),
        sa.CheckConstraint("status IN ('unpaid', 'partial', 'paid')", name="chk_debts_status"),
    )

    op.create_table(
        "fixed_investments",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("name", sa.String(length=150), nullable=False),
        sa.Column("asset_type", sa.String(length=30), nullable=False),
        sa.Column("principal_amount", sa.Numeric(precision=15, scale=2), nullable=False),
        sa.Column("annual_yield_percent", sa.Numeric(precision=6, scale=3), server_default="0", nullable=False),
        sa.Column("start_date", sa.Date(), nullable=False),
        sa.Column("maturity_date", sa.Date(), nullable=True),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("NOW()"), nullable=False),
        sa.CheckConstraint("asset_type IN ('bond', 'deposit', 'gold', 'mutual_fund')", name="chk_fixed_investments_type"),
        sa.CheckConstraint("principal_amount > 0", name="chk_fixed_investments_principal"),
    )

    op.create_table(
        "stock_watchlist",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("symbol", sa.String(length=20), nullable=False, unique=True),
        sa.Column("display_name", sa.String(length=150), nullable=True),
        sa.Column("owned_shares", sa.Numeric(precision=15, scale=4), server_default="0", nullable=False),
        sa.Column("avg_buy_price", sa.Numeric(precision=15, scale=2), server_default="0", nullable=False),
        sa.Column("target_buy_price", sa.Numeric(precision=15, scale=2), nullable=True),
        sa.Column("target_sell_price", sa.Numeric(precision=15, scale=2), nullable=True),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("alert_enabled", sa.Boolean(), server_default="false", nullable=False),
        sa.Column("last_alert_date", sa.Date(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("NOW()"), nullable=False),
    )

    op.create_table(
        "stock_price_cache",
        sa.Column("symbol", sa.String(length=20), sa.ForeignKey("stock_watchlist.symbol", ondelete="CASCADE"), primary_key=True),
        sa.Column("current_price", sa.Numeric(precision=15, scale=2), nullable=True),
        sa.Column("previous_close", sa.Numeric(precision=15, scale=2), nullable=True),
        sa.Column("change_amount", sa.Numeric(precision=15, scale=2), nullable=True),
        sa.Column("change_percent", sa.Numeric(precision=8, scale=4), nullable=True),
        sa.Column("currency", sa.String(length=10), nullable=True),
        sa.Column("history_1m", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("NOW()"), nullable=False),
    )

    op.create_table(
        "calendar_events",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("external_uid", sa.String(length=255), nullable=True, unique=True),
        sa.Column("source", sa.String(length=20), server_default="manual", nullable=False),
        sa.Column("title", sa.String(length=255), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("start_time", sa.DateTime(timezone=True), nullable=False),
        sa.Column("end_time", sa.DateTime(timezone=True), nullable=True),
        sa.Column("is_all_day", sa.Boolean(), server_default="false", nullable=False),
        sa.Column("reminder_days_before", postgresql.ARRAY(sa.Integer()), server_default="{1}", nullable=False),
        sa.Column("last_notified_date", sa.Date(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("NOW()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("NOW()"), nullable=False),
        sa.CheckConstraint("source IN ('yahoo', 'manual')", name="chk_calendar_events_source"),
    )
    op.create_index("idx_calendar_events_start", "calendar_events", [sa.text("start_time ASC")])

    op.create_table(
        "period_cycles",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("start_date", sa.Date(), nullable=False, unique=True),
        sa.Column("end_date", sa.Date(), nullable=True),
        sa.Column("flow_intensity", sa.String(length=20), nullable=True),
        sa.Column("symptoms", postgresql.ARRAY(sa.Text()), server_default="{}", nullable=False),
        sa.Column("mood", sa.String(length=50), nullable=True),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("NOW()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("NOW()"), nullable=False),
        sa.CheckConstraint("flow_intensity IS NULL OR flow_intensity IN ('light', 'medium', 'heavy')", name="chk_period_cycles_flow"),
    )
    op.create_index("idx_period_cycles_start", "period_cycles", [sa.text("start_date DESC")])

    op.create_table(
        "notes",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("content", sa.Text(), server_default="", nullable=False),
        sa.Column("tags", postgresql.ARRAY(sa.Text()), server_default="{}", nullable=False),
        sa.Column("is_pinned", sa.Boolean(), server_default="false", nullable=False),
        sa.Column("is_archived", sa.Boolean(), server_default="false", nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("NOW()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("NOW()"), nullable=False),
    )
    op.execute(
        "CREATE INDEX idx_notes_fts ON notes USING GIN (to_tsvector('simple', coalesce(title, '') || ' ' || coalesce(content, '')));"
    )

    op.create_table(
        "ideas",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("description", sa.Text(), server_default="", nullable=False),
        sa.Column("status", sa.String(length=30), server_default="backlog", nullable=False),
        sa.Column("priority", sa.String(length=20), server_default="medium", nullable=False),
        sa.Column("tags", postgresql.ARRAY(sa.Text()), server_default="{}", nullable=False),
        sa.Column("reference_url", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("NOW()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("NOW()"), nullable=False),
        sa.CheckConstraint("status IN ('backlog', 'exploring', 'in_progress', 'executed', 'archived')", name="chk_ideas_status"),
        sa.CheckConstraint("priority IN ('low', 'medium', 'high')", name="chk_ideas_priority"),
    )

    op.execute(
        """
        CREATE OR REPLACE FUNCTION sync_wallet_balance() RETURNS TRIGGER AS $$
        BEGIN
            IF (TG_OP = 'DELETE' OR TG_OP = 'UPDATE') THEN
                IF OLD.type = 'income' THEN
                    UPDATE wallets SET balance = balance - OLD.amount WHERE id = OLD.wallet_id;
                ELSIF OLD.type = 'expense' THEN
                    UPDATE wallets SET balance = balance + OLD.amount + OLD.admin_fee WHERE id = OLD.wallet_id;
                ELSIF OLD.type = 'transfer' THEN
                    UPDATE wallets SET balance = balance + OLD.amount + OLD.admin_fee WHERE id = OLD.wallet_id;
                    IF OLD.target_wallet_id IS NOT NULL THEN
                        UPDATE wallets SET balance = balance - OLD.amount WHERE id = OLD.target_wallet_id;
                    END IF;
                END IF;
            END IF;

            IF (TG_OP = 'INSERT' OR TG_OP = 'UPDATE') THEN
                IF NEW.type = 'income' THEN
                    UPDATE wallets SET balance = balance + NEW.amount WHERE id = NEW.wallet_id;
                ELSIF NEW.type = 'expense' THEN
                    UPDATE wallets SET balance = balance - NEW.amount - NEW.admin_fee WHERE id = NEW.wallet_id;
                ELSIF NEW.type = 'transfer' THEN
                    UPDATE wallets SET balance = balance - NEW.amount - NEW.admin_fee WHERE id = NEW.wallet_id;
                    IF NEW.target_wallet_id IS NOT NULL THEN
                        UPDATE wallets SET balance = balance + NEW.amount WHERE id = NEW.target_wallet_id;
                    END IF;
                END IF;
            END IF;

            RETURN NULL;
        END;
        $$ LANGUAGE plpgsql;
        """
    )

    op.execute(
        """
        CREATE TRIGGER trg_transactions_sync_balance
        AFTER INSERT OR UPDATE OR DELETE ON transactions
        FOR EACH ROW EXECUTE FUNCTION sync_wallet_balance();
        """
    )


def downgrade() -> None:
    op.execute("DROP TRIGGER IF EXISTS trg_transactions_sync_balance ON transactions;")
    op.execute("DROP FUNCTION IF EXISTS sync_wallet_balance();")
    op.drop_table("ideas")
    op.execute("DROP INDEX IF EXISTS idx_notes_fts;")
    op.drop_table("notes")
    op.drop_table("period_cycles")
    op.drop_table("calendar_events")
    op.drop_table("stock_price_cache")
    op.drop_table("stock_watchlist")
    op.drop_table("fixed_investments")
    op.drop_table("debts")
    op.drop_table("split_bill_items")
    op.drop_table("split_bills")
    op.drop_table("saving_goals")
    op.drop_table("subscriptions")
    op.drop_table("monthly_budgets")
    op.drop_table("transactions")
    op.drop_table("money_categories")
    op.drop_table("wallets")
    op.drop_table("app_settings")
    op.drop_table("push_subscriptions")
    op.drop_table("users")
