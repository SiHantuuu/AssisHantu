"""add recurring_transactions table and monthly_budgets.rollover_enabled

Revision ID: 0010_recurring_budget_rollover
Revises: 0009_net_worth_snapshots
Create Date: 2026-12-29
"""

from collections.abc import Sequence

from alembic import op

revision: str = "0010_recurring_budget_rollover"
down_revision: str | None = "0009_net_worth_snapshots"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute(
        """
        CREATE TABLE IF NOT EXISTS recurring_transactions (
            id SERIAL PRIMARY KEY,
            user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            type VARCHAR(20) NOT NULL CHECK (type IN ('income', 'expense')),
            amount NUMERIC(15, 2) NOT NULL CHECK (amount > 0),
            wallet_id INTEGER NOT NULL REFERENCES wallets(id) ON DELETE CASCADE,
            category_id INTEGER REFERENCES money_categories(id) ON DELETE SET NULL,
            note TEXT NOT NULL,
            frequency VARCHAR(20) NOT NULL CHECK (frequency IN ('daily', 'weekly', 'monthly')),
            next_run_date DATE NOT NULL,
            execution_mode VARCHAR(20) NOT NULL DEFAULT 'auto' CHECK (execution_mode IN ('auto', 'confirm')),
            is_active BOOLEAN NOT NULL DEFAULT TRUE,
            last_notified_date DATE,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        """
    )
    op.execute(
        "CREATE INDEX IF NOT EXISTS idx_recurring_tx_user ON recurring_transactions (user_id);"
    )
    op.execute(
        "ALTER TABLE monthly_budgets ADD COLUMN IF NOT EXISTS rollover_enabled BOOLEAN NOT NULL DEFAULT FALSE;"
    )


def downgrade() -> None:
    op.execute("ALTER TABLE monthly_budgets DROP COLUMN IF EXISTS rollover_enabled;")
    op.execute("DROP TABLE IF EXISTS recurring_transactions;")
