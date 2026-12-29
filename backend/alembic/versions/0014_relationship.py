"""add relationship hub tables (notes, dates, date_ideas, wedding budget & tasks)

Revision ID: 0014_relationship
Revises: 0013_shared_spaces
Create Date: 2026-12-29
"""

from collections.abc import Sequence

from alembic import op

revision: str = "0014_relationship"
down_revision: str | None = "0013_shared_spaces"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute(
        """
        CREATE TABLE IF NOT EXISTS relationship_notes (
            id SERIAL PRIMARY KEY,
            owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            kind VARCHAR(20) NOT NULL CHECK (kind IN ('do', 'dont', 'love_map', 'agreement', 'reflection', 'wishlist')),
            label VARCHAR(120) NOT NULL DEFAULT '',
            content TEXT NOT NULL,
            category VARCHAR(60) NOT NULL DEFAULT '',
            is_starred BOOLEAN NOT NULL DEFAULT FALSE,
            is_private BOOLEAN NOT NULL DEFAULT TRUE,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        CREATE INDEX IF NOT EXISTS ix_relationship_notes_owner ON relationship_notes (owner_id, kind);
        """
    )
    op.execute(
        """
        CREATE TABLE IF NOT EXISTS relationship_dates (
            id SERIAL PRIMARY KEY,
            owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            title VARCHAR(140) NOT NULL,
            event_date DATE NOT NULL,
            recurrence VARCHAR(20) NOT NULL DEFAULT 'yearly' CHECK (recurrence IN ('yearly', 'monthly', 'none')),
            remind_days_before INTEGER NOT NULL DEFAULT 7,
            is_private BOOLEAN NOT NULL DEFAULT TRUE,
            note TEXT NOT NULL DEFAULT '',
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        CREATE INDEX IF NOT EXISTS ix_relationship_dates_owner ON relationship_dates (owner_id, event_date);
        """
    )
    op.execute(
        """
        CREATE TABLE IF NOT EXISTS relationship_date_ideas (
            id SERIAL PRIMARY KEY,
            owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            title VARCHAR(160) NOT NULL,
            est_cost NUMERIC(16, 2) NOT NULL DEFAULT 0,
            done_at TIMESTAMPTZ NULL,
            rating INTEGER NULL CHECK (rating IS NULL OR (rating >= 1 AND rating <= 5)),
            note TEXT NOT NULL DEFAULT '',
            is_private BOOLEAN NOT NULL DEFAULT TRUE,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        CREATE INDEX IF NOT EXISTS ix_relationship_date_ideas_owner ON relationship_date_ideas (owner_id);
        """
    )
    op.execute(
        """
        CREATE TABLE IF NOT EXISTS wedding_budget_items (
            id SERIAL PRIMARY KEY,
            owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            category VARCHAR(80) NOT NULL,
            item_name VARCHAR(140) NOT NULL DEFAULT '',
            estimate NUMERIC(16, 2) NOT NULL DEFAULT 0,
            actual NUMERIC(16, 2) NOT NULL DEFAULT 0,
            paid NUMERIC(16, 2) NOT NULL DEFAULT 0,
            payer VARCHAR(40) NOT NULL DEFAULT 'Berdua',
            due_date DATE NULL,
            status VARCHAR(30) NOT NULL DEFAULT 'Belum' CHECK (status IN ('Belum', 'Survei', 'DP', 'Lunas')),
            note TEXT NOT NULL DEFAULT '',
            is_private BOOLEAN NOT NULL DEFAULT TRUE,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        CREATE INDEX IF NOT EXISTS ix_wedding_budget_owner ON wedding_budget_items (owner_id);
        """
    )
    op.execute(
        """
        CREATE TABLE IF NOT EXISTS wedding_tasks (
            id SERIAL PRIMARY KEY,
            owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            title VARCHAR(200) NOT NULL,
            phase VARCHAR(40) NOT NULL DEFAULT '6 Bulan',
            due_date DATE NULL,
            done_at TIMESTAMPTZ NULL,
            is_private BOOLEAN NOT NULL DEFAULT TRUE,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        CREATE INDEX IF NOT EXISTS ix_wedding_tasks_owner ON wedding_tasks (owner_id);
        """
    )


def downgrade() -> None:
    op.execute("DROP TABLE IF EXISTS wedding_tasks;")
    op.execute("DROP TABLE IF EXISTS wedding_budget_items;")
    op.execute("DROP TABLE IF EXISTS relationship_date_ideas;")
    op.execute("DROP TABLE IF EXISTS relationship_dates;")
    op.execute("DROP TABLE IF EXISTS relationship_notes;")
