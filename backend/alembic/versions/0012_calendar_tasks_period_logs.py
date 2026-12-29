"""add calendar_tasks and period_daily_logs tables

Revision ID: 0012_calendar_tasks_period_logs
Revises: 0011_stock_trades_dividends
Create Date: 2026-12-29
"""

from collections.abc import Sequence

from alembic import op

revision: str = "0012_calendar_tasks_period_logs"
down_revision: str | None = "0011_stock_trades_dividends"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute(
        """
        CREATE TABLE IF NOT EXISTS calendar_tasks (
            id SERIAL PRIMARY KEY,
            user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            title VARCHAR(200) NOT NULL,
            due_date DATE,
            priority VARCHAR(20) NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high')),
            is_done BOOLEAN NOT NULL DEFAULT FALSE,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        """
    )
    op.execute(
        "CREATE INDEX IF NOT EXISTS idx_calendar_tasks_user ON calendar_tasks (user_id, is_done, due_date);"
    )
    op.execute(
        """
        CREATE TABLE IF NOT EXISTS period_daily_logs (
            id SERIAL PRIMARY KEY,
            user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            log_date DATE NOT NULL,
            mood VARCHAR(40),
            energy_level INTEGER CHECK (energy_level IS NULL OR (energy_level >= 1 AND energy_level <= 5)),
            symptoms TEXT DEFAULT '',
            note TEXT DEFAULT '',
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            CONSTRAINT uq_period_daily_logs_user_date UNIQUE (user_id, log_date)
        );
        """
    )


def downgrade() -> None:
    op.execute("DROP TABLE IF EXISTS period_daily_logs;")
    op.execute("DROP TABLE IF EXISTS calendar_tasks;")
