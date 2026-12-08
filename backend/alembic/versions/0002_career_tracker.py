"""add job_applications table for career tracker

Revision ID: 0002_career_tracker
Revises: 0001_initial
Create Date: 2026-12-07 14:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0002_career_tracker"
down_revision: Union[str, None] = "0001_initial"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "job_applications",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("company_name", sa.String(length=150), nullable=False),
        sa.Column("role_title", sa.String(length=150), nullable=False),
        sa.Column("application_stage", sa.String(length=30), server_default="wishlist", nullable=False),
        sa.Column("has_reached_out", sa.Boolean(), server_default="false", nullable=False),
        sa.Column("reach_out_date", sa.Date(), nullable=True),
        sa.Column("reach_out_channel", sa.String(length=50), nullable=True),
        sa.Column("hr_contact", sa.String(length=150), nullable=True),
        sa.Column("work_mode", sa.String(length=20), nullable=True),
        sa.Column("location", sa.String(length=150), nullable=True),
        sa.Column("salary_min", sa.Numeric(precision=15, scale=2), nullable=True),
        sa.Column("salary_max", sa.Numeric(precision=15, scale=2), nullable=True),
        sa.Column("source", sa.String(length=80), nullable=True),
        sa.Column("job_url", sa.Text(), nullable=True),
        sa.Column("applied_date", sa.Date(), nullable=True),
        sa.Column("deadline_date", sa.Date(), nullable=True),
        sa.Column("next_interview_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("notes", sa.Text(), server_default="", nullable=False),
        sa.Column("screenshot_url", sa.Text(), nullable=True),
        sa.Column("last_activity_at", sa.DateTime(timezone=True), server_default=sa.text("NOW()"), nullable=False),
        sa.Column("last_followup_milestone", sa.Integer(), server_default="0", nullable=False),
        sa.Column("last_notified_date", sa.Date(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("NOW()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("NOW()"), nullable=False),
        sa.CheckConstraint(
            "application_stage IN ('wishlist', 'applied', 'screening', 'test', 'interview', 'offering', 'accepted', 'rejected', 'ghosted')",
            name="chk_job_applications_stage",
        ),
        sa.CheckConstraint(
            "work_mode IS NULL OR work_mode IN ('onsite', 'hybrid', 'remote')",
            name="chk_job_applications_work_mode",
        ),
    )
    op.create_index("idx_job_applications_stage", "job_applications", ["application_stage"])
    op.create_index("idx_job_applications_ro", "job_applications", ["has_reached_out"])
    op.create_index("idx_job_applications_activity", "job_applications", [sa.text("last_activity_at DESC")])


def downgrade() -> None:
    op.drop_index("idx_job_applications_activity", table_name="job_applications")
    op.drop_index("idx_job_applications_ro", table_name="job_applications")
    op.drop_index("idx_job_applications_stage", table_name="job_applications")
    op.drop_table("job_applications")
