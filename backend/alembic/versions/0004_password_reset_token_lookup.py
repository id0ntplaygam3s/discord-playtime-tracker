"""password reset token lookup column

Adds token_lookup (SHA-256 hex digest of the reset token, indexed) so
/auth/password-resets/complete finds its candidate row in O(1) instead of
argon2-verifying every approved request (FINDINGS H1).

Note: reset tokens approved BEFORE this migration have no lookup value and can
no longer be completed; approve those requests again to reissue a token.

Revision ID: 0004_password_reset_token_lookup
Revises: 0003_game_canonical_audit_actor
Create Date: 2026-12-24
"""

import sqlalchemy as sa

from alembic import op

revision = "0004_password_reset_token_lookup"
down_revision = "0003_game_canonical_audit_actor"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("password_reset_requests", sa.Column("token_lookup", sa.String(length=64), nullable=True))
    op.create_index("ix_password_reset_requests_token_lookup", "password_reset_requests", ["token_lookup"])


def downgrade() -> None:
    op.drop_index("ix_password_reset_requests_token_lookup", table_name="password_reset_requests")
    op.drop_column("password_reset_requests", "token_lookup")