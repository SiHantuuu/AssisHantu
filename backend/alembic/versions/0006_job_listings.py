"""add job_listings table for n8n job inbox

Revision ID: 0006_job_listings
Revises: 0005_idx_emiten_flags
Create Date: 2026-12-15
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0006_job_listings"
down_revision: str | None = "0005_idx_emiten_flags"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if not inspector.has_table("job_listings"):
        op.execute("DROP SEQUENCE IF EXISTS job_listings_id_seq CASCADE;")
        op.create_table(
            "job_listings",
            sa.Column("id", sa.Integer(), nullable=False),
            sa.Column("user_id", sa.Integer(), nullable=False),
            sa.Column("company_name", sa.String(length=150), nullable=False),
            sa.Column("role_title", sa.String(length=150), nullable=False),
            sa.Column("status", sa.String(length=20), server_default="new", nullable=False),
            sa.Column("work_mode", sa.String(length=20), nullable=True),
            sa.Column("location", sa.String(length=150), nullable=True),
            sa.Column("source", sa.String(length=80), nullable=True),
            sa.Column("job_url", sa.Text(), nullable=True),
            sa.Column("salary_min", sa.Numeric(precision=15, scale=2), nullable=True),
            sa.Column("salary_max", sa.Numeric(precision=15, scale=2), nullable=True),
            sa.Column("deadline_date", sa.Date(), nullable=True),
            sa.Column("notes", sa.Text(), server_default="", nullable=False),
            sa.Column("application_id", sa.Integer(), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
            sa.CheckConstraint(
                "status IN ('new', 'saved', 'applied', 'dismissed')",
                name="chk_job_listings_status",
            ),
            sa.CheckConstraint(
                "work_mode IS NULL OR work_mode IN ('onsite', 'hybrid', 'remote')",
                name="chk_job_listings_work_mode",
            ),
            sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
            sa.ForeignKeyConstraint(["application_id"], ["job_applications.id"], ondelete="SET NULL"),
            sa.PrimaryKeyConstraint("id"),
        )
    op.create_index("idx_job_listings_user", "job_listings", ["user_id"], unique=False, if_not_exists=True)
    op.create_index("idx_job_listings_status", "job_listings", ["status"], unique=False, if_not_exists=True)


def downgrade() -> None:
    op.drop_index("idx_job_listings_status", table_name="job_listings")
    op.drop_index("idx_job_listings_user", table_name="job_listings")
    op.drop_table("job_listings")
