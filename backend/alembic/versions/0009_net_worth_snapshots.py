"""add net_worth_snapshots table for historical net worth trend

Revision ID: 0009_net_worth_snapshots
Revises: 0008_fixed_investment_fees
Create Date: 2026-12-29
"""

from collections.abc import Sequence

from alembic import op

revision: str = "0009_net_worth_snapshots"
down_revision: str | None = "0008_fixed_investment_fees"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute(
        """
        CREATE TABLE IF NOT EXISTS net_worth_snapshots (
            id SERIAL PRIMARY KEY,
            user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            snapshot_date DATE NOT NULL,
            liquid_balance NUMERIC(15, 2) NOT NULL DEFAULT 0,
            fixed_investment_total NUMERIC(15, 2) NOT NULL DEFAULT 0,
            stock_portfolio_idr NUMERIC(15, 2) NOT NULL DEFAULT 0,
            net_worth NUMERIC(15, 2) NOT NULL DEFAULT 0,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            CONSTRAINT uq_net_worth_snapshots_user_date UNIQUE (user_id, snapshot_date)
        );
        """
    )
    op.execute(
        "CREATE INDEX IF NOT EXISTS idx_net_worth_snapshots_user_date ON net_worth_snapshots (user_id, snapshot_date);"
    )


def downgrade() -> None:
    op.execute("DROP TABLE IF EXISTS net_worth_snapshots;")
