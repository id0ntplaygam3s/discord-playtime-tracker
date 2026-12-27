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

## Dashboard layout

The dashboard keeps one shared date range and selected game in the URL
(`range`/`from`/`to`/`game` query params), so links and reloads reproduce the
exact view:

- Quick range pills: `7d`, `30d`, `YTD`, `All`, plus `More` for 90d/180d/
  365d, custom `From`/`To` dates, and year-to-date alignment.
- The game selector picks the game the dashboard focuses on (defaults to the
  top-ranked game).
- `Display options` remembers chart visibility toggles (legend, values, range
  dates, date axis) and bucket granularity in `localStorage`; they are not
  part of the URL.
- `Export CSV` downloads the current dashboard slice.
- The player card has a `This game` / `All games` scope toggle. Picking a game
  in the top games list switches the card to `This game`, and the card title
  shows the game name only in that scope (otherwise it reads `Top players`).
  Player entries show Discord avatars where the player has one.
- The footer shows the running release version (`VersionChip`, served by
  `/api/health`), updated automatically with every release.
- On narrow screens the page navigation is a single scrolling row of tabs
  instead of a wrapping grid; the active tab is scrolled into view.

Range captions and chart captions are derived from the actual bucket data, so
a partially elapsed range is labelled correctly (e.g. a 7d window that has
only 3 elapsed days says so instead of implying a full week).

## List and chart views

`Games` and `Users` pages have a `List` / `Chart` toggle (persisted per
page in `localStorage`). The chart view renders top-N bar charts of the
current ranking; the list view keeps the sortable table with drill-downs.
The Games list also keeps its rows dropdown (30/50/100/250/All).

## Themes

Theme switcher (topbar, persisted in `localStorage`): `System` (follows the
OS preference), `Dark`, `High-contrast`, and `Light`. All charts and pages
are theme-aware via CSS custom properties.

## Player profiles and activity

- `Players` opens a profile page per player: totals, per-game breakdown,
  recent sessions.
- `Activity` shows the per-user activity timeline for the selected range.
- `Compare` overlays two players' activity curves for the same range.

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
- Hard delete untracked game titles (confirmed; destructive)
- Review merge suggestions and ignore/accept them

Merge behavior:

- Merges are non-destructive
- Source records are hidden and linked to canonical targets
- Historical rows retain source provenance
- Aggregations resolve via canonical identity to avoid double counting

Visibility behavior:

- Hidden games are excluded from normal rankings/charts and list endpoints that only show visible games.
- Merged games stay hidden until unmerged; use `Unmerge` instead of `Unhide` for merged identities.

Delete behavior:

- Delete is destructive: the game record plus every session, manual entry,
  adjustment and alias pointing at it are removed.
- Games that were merged into the deleted game become canonical again (their
  canonical reference is cleared).
- The audit trail records a `game_deleted` entry with the deleted game's name
  and cascade counts.

Related API endpoints:

- `GET /api/games/meta/catalog`
- `POST /api/games/{game_id}/rename`
- `DELETE /api/games/{game_id}`
- `POST /api/games/merge`
- `POST /api/games/{game_id}/unmerge`
- `POST /api/games/{game_id}/visibility`
- `GET /api/games/meta/merge-suggestions`
- `POST /api/games/meta/merge-suggestions/{source_game_id}/{target_game_id}/ignore`

## Explanatory tooltips

Two trigger styles open the same portal-rendered bubble:

- **Hover the content itself** — card titles, column headers and concept
  labels ("Combined", "Shared games", "Target hours") carry a dotted
  underline; hover, keyboard-focus or tap the text to learn what it means or
  how it is calculated.
- **The "i" button** — used where a single glyph is tidier than an underlined
  label: toolbars, checkboxes and settings keys.

Coverage spans every page: settings keys, import modes, admin decisions,
graph toggles, dashboard display options, the meaning of the playtime
sources (automatic, historical, adjustments), the permission codes on the
Permissions screen, and the recorded session length behind the activity
screen's relative times. Controls that explain
themselves stay untipped. Bubbles are portal-rendered, so a scrolling table
or panel never clips them, and an open menu or dialog keeps painting over a
tooltip behind it.

## Next

See [operations](operations.md) for backups and upgrades, or
[troubleshooting](troubleshooting.md) when something looks wrong.
