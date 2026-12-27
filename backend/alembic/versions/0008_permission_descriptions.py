"""sync permission descriptions with the seed catalog

Revision ID: 0008_permission_descriptions
Revises: 0007_game_deleted_audit_action
Create Date: 2026-12-27
"""

import sqlalchemy as sa

from alembic import op

revision = "0008_permission_descriptions"
down_revision = "0007_game_deleted_audit_action"
branch_labels = None
depends_on = None

# The seed catalog (app/core/permissions.py) gained fuller descriptions so the
# permissions page can explain every code in a tooltip. Seeding only inserts
# missing rows, so rows created by older installs keep the old one-liner; this
# syncs existing descriptions by code. Text-only, no schema change. The values
# are duplicated here on purpose: migrations must not import application code.
_DESCRIPTIONS = {
    "dashboard.view": "Shows the Dashboard page with aggregate playtime statistics and charts.",
    "games.view": "Shows the Games list, the Games chart and game profile pages.",
    "users.view": "Shows the Players list and player profile pages.",
    "users.manage": "Accounts page: create accounts, change roles, enable or disable accounts, export the player list.",
    "playtime.view": "Read playtime beyond your own: the Activity screen, game comparison and other accounts' entries.",
    "playtime.manage_own": "Add, edit or remove your own playtime entries on the Playtime management page.",
    "playtime.manage_all": "Add, edit or remove anyone's playtime entries, including manual entries and adjustments.",
    "imports.view": "Shows the Imports page for CSV and Steam profile imports.",
    "imports.manage": "Run CSV and Steam imports, which create or update playtime entries in bulk.",
    "audit.view": "Shows the Audit log of administrative and account actions.",
    "registrations.view": "Shows the Registrations page listing pending join requests.",
    "registrations.manage": "Approve or reject pending join requests on the Registrations page.",
    "settings.view": "Shows the Settings page and the System status page.",
    "settings.manage": "Change runtime settings such as the app name, registration options and session retention.",
    "accounts.reset_password": "Approve password-reset requests and set a new password for another account.",
    "accounts.unlock": "Unlock accounts that were locked after repeated failed sign-in attempts.",
    "accounts.disable": "Disable or re-enable an account; a disabled account cannot sign in.",
    "permissions.view": "Shows the Permissions page with the role matrix and per-user overrides.",
    "permissions.manage": "Change role defaults in the matrix and set per-user allow/deny overrides.",
}

_OLD_DESCRIPTIONS = {
    "dashboard.view": "View dashboard",
    "games.view": "View games",
    "users.view": "View users",
    "users.manage": "Manage users/accounts",
    "playtime.view": "View playtime",
    "playtime.manage_own": "Manage own playtime",
    "playtime.manage_all": "Manage all playtime",
    "imports.view": "View imports",
    "imports.manage": "Manage imports",
    "audit.view": "View audit log",
    "registrations.view": "View registrations",
    "registrations.manage": "Manage registrations",
    "settings.view": "View settings",
    "settings.manage": "Manage settings",
    "accounts.reset_password": "Reset passwords",
    "accounts.unlock": "Unlock accounts",
    "accounts.disable": "Disable accounts",
    "permissions.view": "View permissions",
    "permissions.manage": "Manage permissions",
}


_UPDATE = sa.text("UPDATE permissions SET description = :description WHERE code = :code")


def upgrade() -> None:
    for code, description in _DESCRIPTIONS.items():
        op.execute(_UPDATE.bindparams(code=code, description=description))


def downgrade() -> None:
    for code, description in _OLD_DESCRIPTIONS.items():
        op.execute(_UPDATE.bindparams(code=code, description=description))