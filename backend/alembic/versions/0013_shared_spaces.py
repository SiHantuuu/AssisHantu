"""add shared_spaces and shared_space_members tables

Revision ID: 0013_shared_spaces
Revises: 0012_calendar_tasks_period_logs
Create Date: 2026-12-29
"""

from collections.abc import Sequence

from alembic import op

revision: str = "0013_shared_spaces"
down_revision: str | None = "0012_calendar_tasks_period_logs"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute(
        """
        CREATE TABLE IF NOT EXISTS shared_spaces (
            id SERIAL PRIMARY KEY,
            owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            name VARCHAR(120) NOT NULL,
            description TEXT DEFAULT '',
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        """
    )
    op.execute(
        """
        CREATE TABLE IF NOT EXISTS shared_space_members (
            id SERIAL PRIMARY KEY,
            space_id INTEGER NOT NULL REFERENCES shared_spaces(id) ON DELETE CASCADE,
            user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            role VARCHAR(20) NOT NULL DEFAULT 'editor' CHECK (role IN ('owner', 'editor', 'viewer')),
            joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            CONSTRAINT uq_shared_space_member UNIQUE (space_id, user_id)
        );
        """
    )


def downgrade() -> None:
    op.execute("DROP TABLE IF EXISTS shared_space_members;")
    op.execute("DROP TABLE IF EXISTS shared_spaces;")
