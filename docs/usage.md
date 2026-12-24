# Usage

Day-2 flows: signing in, reading the dashboard, importing historical data, and
administering games.

*Applies to: current `main` (post-v1.1.3).*

## First login

On the login page:

- `Continue as Guest` gives immediate read-only viewer access.
- `User Sign In` authenticates approved user accounts linked to tracked Discord users.
- `Register` creates a pending account request for a tracked Discord user.
- `Admin Sign In` uses `ADMIN_USERNAME` and `ADMIN_PASSWORD` as bootstrap/recovery access.

Account and registration flow:

- Registration is limited to Discord users already tracked in the database.
- Pending registrations require admin approval before login is allowed.
- Administrators approve/reject from `Registrations`.
- Guest access can be disabled at runtime in `Settings`.

Password reset flow (self-hosted, no email dependency):

- User submits a reset request from the login page.
- Admin approves the request in `Registrations` and receives a one-time reset token.
- User completes the reset with the token on the login page.

Admin-only pages are hidden/blocked for viewer sessions.

## Dashboard ranges

The dashboard maintains independent state for:

- selected game
- selected-game activity range
- all-games activity range
- activity-over-time range

Most Played Games still defaults the selected game to the first ranked game.
Most Active in Selected Game and Most Active Players (All Games) use independent
date-range tabs.

The Games and Games Graph pages include a rows dropdown: default 50 rows, plus
30, 100, 250 and an All option for a full overview.

## Steam profile imports

Steam imports are optional and admin-only.

Configure in `.env`:

```env
STEAM_API_KEY=your_steam_web_api_key
```

Restart the backend if changed:

```bash
docker compose up -d
```

Use in the UI (`Imports` page):

1. Select a Discord user.
2. Enter a Steam profile URL, vanity name, or SteamID64.
3. Click `Preview Steam Games`.
4. Review detected games and playtime minutes.
5. Click `Import From Steam`.

Behavior:

- Imported Steam data is stored in `manual_playtime` with source `imported`.
- No fake activity sessions are created.
- Optional replace mode soft-deletes prior Steam imports from the same Steam profile tag before writing new records.

## CSV imports (historical data)

CSV header:

```csv
Discord User,Game,Hours,Minutes,Source,Note
John,Minecraft,1240,0,historical,Existing stats
```

Preferred header for safer matching:

```csv
Discord User ID,Discord User,Game,Hours,Minutes,Source,Note
123456789012345678,John,Minecraft,1240,0,historical,Existing stats
```

When `Discord User ID` is provided, import matching uses Discord IDs first
(recommended), then falls back to name matching only when the ID is missing.

Flow: preview → validation report → confirm import → transactional write with
audit.

## Games admin

The `Games Admin` page is available to users with `permissions.manage` and
provides a UI for:

- Rename game titles
- Merge duplicate games into a canonical target
- Unmerge previously merged game identities
- Hide or unhide games from rankings/charts (for noise titles such as Spacewar)
- Review merge suggestions and ignore/accept them

Merge behavior:

- Merges are non-destructive
- Source records are hidden and linked to canonical targets
- Historical rows retain source provenance
- Aggregations resolve via canonical identity to avoid double counting

Visibility behavior:

- Hidden games are excluded from normal rankings/charts and list endpoints that only show visible games.
- Merged games stay hidden until unmerged; use `Unmerge` instead of `Unhide` for merged identities.

Related API endpoints:

- `GET /api/games/meta/catalog`
- `POST /api/games/{game_id}/rename`
- `POST /api/games/merge`
- `POST /api/games/{game_id}/unmerge`
- `POST /api/games/{game_id}/visibility`
- `GET /api/games/meta/merge-suggestions`
- `POST /api/games/meta/merge-suggestions/{source_game_id}/{target_game_id}/ignore`

## Next

See [operations](operations.md) for backups and upgrades, or
[troubleshooting](troubleshooting.md) when something looks wrong.
