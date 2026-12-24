"""admin brute-force lockout columns

Adds failed_login_attempts / locked_until to admin_users so the legacy
/auth/login endpoint gets the same brute-force lockout UserAccount already
has (FINDINGS L3). Reuses the auth_max_failed_login_attempts /
auth_lock_minutes runtime settings.

Revision ID: 0005_admin_lockout
Revises: 0004_password_reset_token_lookup
Create Date: 2026-12-24
"""

import sqlalchemy as sa

from alembic import op

revision = "0005_admin_lockout"
down_revision = "0004_password_reset_token_lookup"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("admin_users", sa.Column("failed_login_attempts", sa.Integer(), nullable=False, server_default="0"))
    op.add_column("admin_users", sa.Column("locked_until", sa.DateTime(timezone=True), nullable=True))


def downgrade() -> None:
    op.drop_column("admin_users", "locked_until")
    op.drop_column("admin_users", "failed_login_attempts")