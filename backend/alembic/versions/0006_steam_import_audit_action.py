"""add steam_import audit action

Revision ID: 0006_steam_import_audit_action
Revises: 0005_admin_lockout
Create Date: 2026-12-24
"""

import sqlalchemy as sa

from alembic import op

revision = "0006_steam_import_audit_action"
down_revision = "0005_admin_lockout"
branch_labels = None
depends_on = None

# Full AuditAction list as of 0006 (28 values): the 0003 list plus
# 'steam_import'. Steam imports previously reused 'csv_import', which made
# them indistinguishable in the audit trail (FINDINGS L1).
_ACTIONS = (
    "'manual_playtime_created', 'manual_playtime_soft_deleted', 'adjustment_created', "
    "'game_merged', 'game_renamed', 'csv_import', 'steam_import', "
    "'registration_submitted', 'registration_approved', 'registration_rejected', "
    "'login_success', 'login_failure', 'account_locked', 'account_unlocked', "
    "'account_disabled', 'account_enabled', 'password_reset_requested', "
    "'password_reset_approved', 'password_reset_completed', 'role_changed', "
    "'permission_changed', 'user_account_changed', 'settings_changed', "
    "'game_created', 'game_canonical_changed', 'game_unmerged', "
    "'merge_suggestion_ignored', 'merge_suggestion_accepted'"
)


def upgrade() -> None:
    bind = op.get_bind()
    # SQLite keeps the old embedded CHECK from 0001 (it cannot drop/recreate
    # table-level constraints in place without a table rebuild); Postgres is
    # the production target and is updated here. Accepted limitation, same as
    # 0002/0003.
    if bind.dialect.name != "sqlite":
        op.drop_constraint("ck_audit_logs_action", "audit_logs", type_="check")
        op.create_check_constraint("ck_audit_logs_action", "audit_logs", f"action IN ({_ACTIONS})")


def downgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name != "sqlite":
        op.drop_constraint("ck_audit_logs_action", "audit_logs", type_="check")
        # The 0003 list (27 values, no 'steam_import').
        op.create_check_constraint(
            "ck_audit_logs_action",
            "audit_logs",
            "action IN ('manual_playtime_created', 'manual_playtime_soft_deleted', 'adjustment_created', 'game_merged', 'game_renamed', 'csv_import', 'registration_submitted', 'registration_approved', 'registration_rejected', 'login_success', 'login_failure', 'account_locked', 'account_unlocked', 'account_disabled', 'account_enabled', 'password_reset_requested', 'password_reset_approved', 'password_reset_completed', 'role_changed', 'permission_changed', 'user_account_changed', 'settings_changed', 'game_created', 'game_canonical_changed', 'game_unmerged', 'merge_suggestion_ignored', 'merge_suggestion_accepted')",
        )