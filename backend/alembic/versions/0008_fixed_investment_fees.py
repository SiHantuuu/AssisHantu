"""add tax_fee_percent and admin_fee_monthly to fixed_investments

Revision ID: 0008_fixed_investment_fees
Revises: 0007_user_token_version
Create Date: 2026-12-29
"""

from collections.abc import Sequence

from alembic import op

revision: str = "0008_fixed_investment_fees"
down_revision: str | None = "0007_user_token_version"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute(
        "ALTER TABLE fixed_investments ADD COLUMN IF NOT EXISTS tax_fee_percent NUMERIC(6, 3) NOT NULL DEFAULT 0;"
    )
    op.execute(
        "ALTER TABLE fixed_investments ADD COLUMN IF NOT EXISTS admin_fee_monthly NUMERIC(15, 2) NOT NULL DEFAULT 0;"
    )


def downgrade() -> None:
    op.execute("ALTER TABLE fixed_investments DROP COLUMN IF EXISTS admin_fee_monthly;")
    op.execute("ALTER TABLE fixed_investments DROP COLUMN IF EXISTS tax_fee_percent;")
