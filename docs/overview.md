# Overview

Discord Playtime Tracker is a self-hosted tracker for game activity your
Discord bot can observe. It combines presence-derived sessions with
historical and manual records and keeps every total auditable through source
records and admin audit logs.

*Applies to: current `main` (post-v1.1.3).*

## What it does

- Tracks Discord observed activity sessions from `playing` presence events
- Shows per-user and per-game playtime totals
- Shows currently active sessions
- Supports historical/manual playtime (for pre-tracker hours)
- Supports manual positive/negative adjustments
- Writes audit log entries for admin changes
- Supports guest, user, and admin application access with role/permission enforcement
- Supports registration requests tied to known Discord users and admin approval
- Supports account lock/disable controls and administrator-managed password reset workflow
- Stores runtime feature/settings controls in PostgreSQL for persistence across container restarts

## Behavior highlights

- Bot accounts are ignored for tracking and session logging.
- On startup, all non-bot guild members are synchronized (including offline members) so user lists are complete.
- The bot degrades gracefully: without a token the app still serves manual and historical data.

## What it is not

Important limitations:

- Discord activity is not an authoritative global playtime source like Steam.
- Historical Discord playtime cannot be reconstructed unless this tracker already captured it.
- Some activity may be hidden or unavailable depending on Discord privacy settings/intents/outages.
- Bot downtime can create missing observed time.
- Missing time is never faked; use manual adjustments for corrections.

## Access model

Role defaults: `guest`, `user`, `admin`. Permission enforcement is server-side
for every protected API. Effective permission precedence:

1. Per-user override
2. Role default
3. Guest/default fallback
4. Deny by default

Core permissions include: `dashboard.view`, `games.view`, `users.view`,
`playtime.view`, `playtime.manage_own`, `playtime.manage_all`,
`imports.manage`, `audit.view`, `registrations.manage`, `users.manage`,
`permissions.manage`, `settings.manage`.

## Data stored

Stored:

- Guild ID/name
- Discord user ID/username/display name/avatar URL
- Game names and app IDs
- Session timestamps
- Manual playtime and adjustments
- Audit logs

Not stored: message contents, DMs, voice audio. The bot does not read
messages, DMs, or voice content. Full details in the [Privacy
Policy](../PRIVACY_POLICY.md).

## Next

Follow the [quickstart](quickstart.md) to run a stack, or read the
[architecture](architecture.md) page for the module map.
