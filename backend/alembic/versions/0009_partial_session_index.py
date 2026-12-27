"""make the one-open-session-per-user index partial on sqlite too

Revision ID: 0009_partial_session_index
Revises: 0008_permission_descriptions
Create Date: 2026-12-27
"""

import sqlalchemy as sa

from alembic import op

revision = "0009_partial_session_index"
down_revision = "0008_permission_descriptions"
branch_labels = None
depends_on = None

# Migration 0001 created uq_active_session_per_user with postgresql_where only.
# Alembic ignores postgresql_where on SQLite, so sqlite installs got a plain
# unique index on (guild_id, user_id): any second session for the same user
# failed, even long-ended ones (the demo-data seeder hit this). Recreate the
# index with the partial predicate on both dialects.


def upgrade() -> None:
    op.drop_index("uq_active_session_per_user", table_name="activity_sessions")
    op.create_index(
        "uq_active_session_per_user",
        "activity_sessions",
        ["guild_id", "user_id"],
        unique=True,
        postgresql_where=sa.text("ended_at IS NULL"),
        sqlite_where=sa.text("ended_at IS NULL"),
    )


def downgrade() -> None:
    # Restore the 0001 definition verbatim (postgresql_where only), which on
    # sqlite is a plain unique index - the pre-fix state.
    op.drop_index("uq_active_session_per_user", table_name="activity_sessions")
    op.create_index(
        "uq_active_session_per_user",
        "activity_sessions",
        ["guild_id", "user_id"],
        unique=True,
        postgresql_where=sa.text("ended_at IS NULL"),
    )
