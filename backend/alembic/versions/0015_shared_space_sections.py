"""add shared_space_sections table for selective relationship sharing

Revision ID: 0015_shared_space_sections
Revises: 0014_relationship
Create Date: 2026-12-29
"""

from collections.abc import Sequence

from alembic import op

revision: str = "0015_shared_space_sections"
down_revision: str | None = "0014_relationship"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute(
        """
        CREATE TABLE IF NOT EXISTS shared_space_sections (
            id SERIAL PRIMARY KEY,
            space_id INTEGER NOT NULL REFERENCES shared_spaces(id) ON DELETE CASCADE,
            section VARCHAR(40) NOT NULL,
            permission VARCHAR(10) NOT NULL DEFAULT 'view' CHECK (permission IN ('view', 'edit')),
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            CONSTRAINT uq_shared_space_section UNIQUE (space_id, section)
        );
        CREATE INDEX IF NOT EXISTS ix_shared_space_sections_space ON shared_space_sections (space_id);
        """
    )


def downgrade() -> None:
    op.execute("DROP TABLE IF EXISTS shared_space_sections;")
