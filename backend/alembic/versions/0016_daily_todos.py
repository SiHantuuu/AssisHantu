"""add daily_todos and daily_todo_logs tables with 4-quadrant priority matrix

Revision ID: 0016_daily_todos
Revises: 0015_shared_space_sections
Create Date: 2027-01-01
"""

from collections.abc import Sequence

from alembic import op

revision: str = "0016_daily_todos"
down_revision: str | None = "0015_shared_space_sections"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute(
        """
        CREATE TABLE IF NOT EXISTS daily_todos (
            id SERIAL PRIMARY KEY,
            user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            title VARCHAR(200) NOT NULL,
            note TEXT NOT NULL DEFAULT '',
            difficulty VARCHAR(16) NOT NULL DEFAULT 'medium' CHECK (difficulty IN ('high', 'medium', 'low')),
            due_date DATE NULL,
            quadrant VARCHAR(20) NOT NULL DEFAULT 'schedule' CHECK (quadrant IN ('do_now', 'schedule', 'quick_win', 'later')),
            quadrant_manual BOOLEAN NOT NULL DEFAULT FALSE,
            is_recurring BOOLEAN NOT NULL DEFAULT FALSE,
            todo_date DATE NOT NULL DEFAULT CURRENT_DATE,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        CREATE INDEX IF NOT EXISTS ix_daily_todos_user_date ON daily_todos (user_id, todo_date);
        """
    )
    op.execute(
        """
        CREATE TABLE IF NOT EXISTS daily_todo_logs (
            id SERIAL PRIMARY KEY,
            user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            todo_id INTEGER NOT NULL REFERENCES daily_todos(id) ON DELETE CASCADE,
            completed_date DATE NOT NULL,
            completed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            CONSTRAINT uq_daily_todo_log UNIQUE (todo_id, completed_date)
        );
        CREATE INDEX IF NOT EXISTS ix_daily_todo_logs_user_date ON daily_todo_logs (user_id, completed_date);
        """
    )


def downgrade() -> None:
    op.execute("DROP TABLE IF EXISTS daily_todo_logs;")
    op.execute("DROP TABLE IF EXISTS daily_todos;")
