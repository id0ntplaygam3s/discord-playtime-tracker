from __future__ import annotations

# Descriptions are user-facing: the permissions page renders each one as a
# tooltip next to its code, so they explain what the permission lets an
# account actually do in the UI. Migration 0008 syncs existing rows.
PERMISSIONS = {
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


class PermissionCode:
    DASHBOARD_VIEW = "dashboard.view"
    GAMES_VIEW = "games.view"
    USERS_VIEW = "users.view"
    USERS_MANAGE = "users.manage"
    PLAYTIME_VIEW = "playtime.view"
    PLAYTIME_MANAGE_OWN = "playtime.manage_own"
    PLAYTIME_MANAGE_ALL = "playtime.manage_all"
    IMPORTS_VIEW = "imports.view"
    IMPORTS_MANAGE = "imports.manage"
    AUDIT_VIEW = "audit.view"
    REGISTRATIONS_VIEW = "registrations.view"
    REGISTRATIONS_MANAGE = "registrations.manage"
    SETTINGS_VIEW = "settings.view"
    SETTINGS_MANAGE = "settings.manage"
    ACCOUNTS_RESET_PASSWORD = "accounts.reset_password"
    ACCOUNTS_UNLOCK = "accounts.unlock"
    ACCOUNTS_DISABLE = "accounts.disable"
    PERMISSIONS_VIEW = "permissions.view"
    PERMISSIONS_MANAGE = "permissions.manage"
