"""idx_emiten directory table

Revision ID: 0004_idx_emiten
Revises: 0003_multiuser_firebase
Create Date: 2026-12-08
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0004_idx_emiten"
down_revision: str | None = "0003_multiuser_firebase"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "idx_emiten",
        sa.Column("symbol", sa.String(length=20), nullable=False),
        sa.Column("code", sa.String(length=10), nullable=False),
        sa.Column("company_name", sa.String(length=255), nullable=False),
        sa.Column("sector", sa.String(length=100), server_default="Lainnya", nullable=False),
        sa.Column("board", sa.String(length=50), server_default="Utama", nullable=False),
        sa.Column("is_active", sa.Boolean(), server_default="true", nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.PrimaryKeyConstraint("symbol"),
        sa.UniqueConstraint("code"),
    )
    op.create_index("idx_idx_emiten_code", "idx_emiten", ["code"], unique=False)
    op.create_index("idx_idx_emiten_sector", "idx_emiten", ["sector"], unique=False)


def downgrade() -> None:
    op.drop_index("idx_idx_emiten_sector", table_name="idx_emiten")
    op.drop_index("idx_idx_emiten_code", table_name="idx_emiten")
    op.drop_table("idx_emiten")
