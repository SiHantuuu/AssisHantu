"""add stock_trades and stock_dividends tables

Revision ID: 0011_stock_trades_dividends
Revises: 0010_recurring_budget_rollover
Create Date: 2026-12-29
"""

from collections.abc import Sequence

from alembic import op

revision: str = "0011_stock_trades_dividends"
down_revision: str | None = "0010_recurring_budget_rollover"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute(
        """
        CREATE TABLE IF NOT EXISTS stock_trades (
            id SERIAL PRIMARY KEY,
            user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            symbol VARCHAR(20) NOT NULL,
            side VARCHAR(10) NOT NULL CHECK (side IN ('buy', 'sell')),
            shares NUMERIC(15, 4) NOT NULL CHECK (shares > 0),
            price NUMERIC(15, 4) NOT NULL CHECK (price >= 0),
            fee NUMERIC(15, 2) NOT NULL DEFAULT 0,
            realized_pl_idr NUMERIC(15, 2) NOT NULL DEFAULT 0,
            trade_date DATE NOT NULL,
            note TEXT,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        """
    )
    op.execute(
        "CREATE INDEX IF NOT EXISTS idx_stock_trades_user ON stock_trades (user_id, trade_date DESC);"
    )
    op.execute(
        """
        CREATE TABLE IF NOT EXISTS stock_dividends (
            id SERIAL PRIMARY KEY,
            user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            symbol VARCHAR(20) NOT NULL,
            amount_idr NUMERIC(15, 2) NOT NULL CHECK (amount_idr > 0),
            ex_date DATE,
            pay_date DATE NOT NULL,
            wallet_id INTEGER REFERENCES wallets(id) ON DELETE SET NULL,
            note TEXT,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        """
    )
    op.execute(
        "CREATE INDEX IF NOT EXISTS idx_stock_dividends_user ON stock_dividends (user_id, pay_date DESC);"
    )


def downgrade() -> None:
    op.execute("DROP TABLE IF EXISTS stock_dividends;")
    op.execute("DROP TABLE IF EXISTS stock_trades;")
