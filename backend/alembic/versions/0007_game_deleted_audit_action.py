"""add game_deleted audit action

Revision ID: 0007_game_deleted_audit_action
Revises: 0006_steam_import_audit_action
Create Date: 2026-12-26
"""

import sqlalchemy as sa

from alembic import op

revision = "0007_game_deleted_audit_action"
down_revision = "0006_steam_import_audit_action"
branch_labels = None
depends_on = None

# Full AuditAction list as of 0007 (29 values): the 0006 list plus
# 'game_deleted'. The games admin gained a hard delete (DELETE /games/{id})
# and the audit trail needs a dedicated action; the deleted game's name is
# preserved in metadata_json because the audit row's target_game_id FK is
# ON DELETE SET NULL.
_ACTIONS = (
    "'manual_playtime_created', 'manual_playtime_soft_deleted', 'adjustment_created', "
    "'game_merged', 'game_renamed', 'csv_import', 'steam_import', "
    "'registration_submitted', 'registration_approved', 'registration_rejected', "
    "'login_success', 'login_failure', 'account_locked', 'account_unlocked', "
    "'account_disabled', 'account_enabled', 'password_reset_requested', "
    "'password_reset_approved', 'password_reset_completed', 'role_changed', "
    "'permission_changed', 'user_account_changed', 'settings_changed', "
    "'game_created', 'game_canonical_changed', 'game_unmerged', 'game_deleted', "
    "'merge_suggestion_ignored', 'merge_suggestion_accepted'"
)


def upgrade() -> None:
    bind = op.get_bind()
    # SQLite keeps the old embedded CHECK from 0001 (it cannot drop/recreate
    # table-level constraints in place without a table rebuild); Postgres is
    # the production target and is updated here. Accepted limitation, same as
    # 0002/0003/0006.
    if bind.dialect.name != "sqlite":
        op.drop_constraint("ck_audit_logs_action", "audit_logs", type_="check")
        op.create_check_constraint("ck_audit_logs_action", "audit_logs", f"action IN ({_ACTIONS})")


def downgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name != "sqlite":
        op.drop_constraint("ck_audit_logs_action", "audit_logs", type_="check")
        # The 0006 list (28 values, no 'game_deleted').
        op.create_check_constraint(
            "ck_audit_logs_action",
            "audit_logs",
            "action IN ('manual_playtime_created', 'manual_playtime_soft_deleted', 'adjustment_created', 'game_merged', 'game_renamed', 'csv_import', 'steam_import', 'registration_submitted', 'registration_approved', 'registration_rejected', 'login_success', 'login_failure', 'account_locked', 'account_unlocked', 'account_disabled', 'account_enabled', 'password_reset_requested', 'password_reset_approved', 'password_reset_completed', 'role_changed', 'permission_changed', 'user_account_changed', 'settings_changed', 'game_created', 'game_canonical_changed', 'game_unmerged', 'merge_suggestion_ignored', 'merge_suggestion_accepted')",
        )
