"""add is_syariah and is_lq45 flags to idx_emiten

Revision ID: 0005_idx_emiten_flags
Revises: 0004_idx_emiten
Create Date: 2026-12-08
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0005_idx_emiten_flags"
down_revision: str | None = "0004_idx_emiten"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "idx_emiten",
        sa.Column("is_syariah", sa.Boolean(), server_default="false", nullable=False),
    )
    op.add_column(
        "idx_emiten",
        sa.Column("is_lq45", sa.Boolean(), server_default="false", nullable=False),
    )
    op.create_index("idx_idx_emiten_board", "idx_emiten", ["board"], unique=False)
    op.create_index("idx_idx_emiten_syariah", "idx_emiten", ["is_syariah"], unique=False)


def downgrade() -> None:
    op.drop_index("idx_idx_emiten_syariah", table_name="idx_emiten")
    op.drop_index("idx_idx_emiten_board", table_name="idx_emiten")
    op.drop_column("idx_emiten", "is_lq45")
    op.drop_column("idx_emiten", "is_syariah")
