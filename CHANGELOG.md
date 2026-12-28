# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.10.0] - 2026-12-28

### Changed

- The mobile Admin dropdown now rides the chip strip as its last entry
  instead of floating above it: swipe the strip to the end to reach it,
  and its menu opens over the page — never clipped by the strip — closing
  again when the strip or page scrolls.

## [1.9.0] - 2026-12-28

### Changed

- The mobile navigation no longer lists the six admin pages as flat chips:
  the Admin group renders as a dropdown beside the chip strip, matching the
  desktop grouping, and the guest account menu shows only "Return to Login"
  instead of also offering a redundant "Sign out".

### Fixed

- "Return to Login" now actually lands on the Admin Sign In tab. The flag
  that forces the tab was cleared by the sign-out that immediately follows,
  so the button behaved identically to a plain sign-out.

## [1.8.0] - 2026-12-27

### Added

- Settings finite-choice fields are dropdowns: the default registration role
  lists the roles that exist in the permission system (fetched live, with a
  static fallback), and the two dashboard default-range settings offer the
  dashboard range vocabulary. A stored value outside the option list stays
  visible as an extra option instead of being lost on save.

### Changed

- Explanatory tooltips now read as hover-text on the label itself in most
  places — filter checkboxes, graph toggles, settings keys, permission codes
  and system stats carry the dotted underline — with the "i" button reserved
  for the few spots beside toolbar buttons.

## [1.7.0] - 2026-12-27

### Added

- Mobile navigation is now a single scrolling row of tabs; the active tab
  is scrolled into view and the tab bar no longer wraps or shifts between
  screens. The desktop layout is unchanged.
- Every permission code explains itself: role defaults and per-user
  overrides on the Permissions screen show an info tip with the rendered
  permission description, and the seeded descriptions were enriched.
- The activity screen's relative time text now reveals the recorded
  session length in a tooltip: elapsed time for running sessions, the
  full span for stopped ones.
- Playtime forms start empty instead of pre-filled zeros, reject bad
  numbers locally, and explain what each field does.
- Dashboard forms validate their inputs before submitting: settings
  numerics must be whole numbers of one or more, text settings are
  trimmed and capped, sign-in/registration/reset reject empty or
  mismatched credentials locally (without burning the login rate quota),
  Steam import re-checks the profile and game cap at import time, and
  the game rename caps the new title at the database limit.

### Changed

- Resetting permissions to defaults asks for confirmation first; the
  action clears every per-user override in one click.

### Fixed

- Adjustments reject out-of-range hour/minute values, and setting an
  absolute total of zero is now a valid correction instead of an error.
- Renaming a game trims the new title and rejects blank or oversized
  titles with a clear error instead of a database failure.
- The active-session uniqueness constraint is a partial index on SQLite
  too, so multiple ended sessions for a user are accepted instead of
  failing with a server error; only a second open session is rejected,
  matching Postgres.

## [1.6.1] - 2026-12-27

### Fixed

- Hard deleting a game could fail with a database constraint error and leave
  the game in place. The `game_deleted` audit row and the game delete were
  queued in the same flush, and the delete could run before the audit insert,
  tripping the audit table's foreign key. The audit row is now flushed first;
  its `target_game_id` is cleared by the foreign key's `ON DELETE SET NULL`.
  User deletion had the same ordering hazard and the same fix.

## [1.6.0] - 2026-12-26

### Added

- Player rows in the dashboard top-players lists and the game profile top
  players table now show Discord avatars when available, falling back to the
  initials circle.
- Games Admin can hard delete untracked game titles: the game record plus its
  sessions, manual entries, adjustments and aliases are removed (confirmed),
  games merged into the deleted title become canonical again, and the audit
  trail records a `game_deleted` entry with cascade counts.

### Changed

- The dashboard player card title follows its scope: it shows the selected
  game's name only in `This game` scope, and picking a game in the top-games
  list switches the card to `This game` so both lists stay in sync.

## [1.5.0] - 2026-12-26

### Changed

- Tooltips now explain content, not just controls: card titles, column
  headers and concept labels ("Combined", "Shared games", "Target hours")
  carry a dotted-underline text trigger with hover/focus/tap explanations,
  while toolbars, checkboxes and settings keys keep the "i" button. Coverage
  extends across every page.

## [1.4.0] - 2026-12-26

### Added

- Explanatory tooltips: a small "i" affordance beside non-obvious controls on
  every page (settings keys, import modes, admin decisions, graph toggles,
  dashboard display options) explains what a control does or why to change
  it. Bubbles are portal-rendered, so scrolling tables and panels never clip
  them, and open menus or dialogs keep priority over tooltips behind them.

## [1.3.0] - 2026-12-26

### Added

- UI/UX overhaul across every page: shared page headers, card/stat-grid
  layouts, list + chart view toggles on the Games and Users pages, and a
  consistent toolbar/error/loading treatment.
- Dashboard: single URL-stored date range and selected game (shareable
  links), quick-range pills (7d/30d/YTD/All + More menu), persisted display
  options (legend, values, range dates, date axis), and CSV export of the
  current slice.
- Four themes: System, Dark, High-contrast and Light, with theme-aware
  charts.
- Footer version chip: the running release version comes from
  `/api/health`; the backend image bakes the release tag via an
  `APP_VERSION` build arg (runtime env still wins).
- Accessibility: WCAG AA contrast in all themes, visible focus outlines,
  `prefers-reduced-motion` support, 44px touch targets on small screens, and
  keyboard support (Escape/outside-click) for menus and dialogs.
- Tests: vitest unit tests for range/granularity logic and a Playwright
  layout smoke test (no horizontal overflow at 1440px and 390px) wired into
  CI.

### Changed

- Dashboard range captions are derived from the actual bucket data, so a
  partially elapsed custom range is labelled correctly instead of implying a
  full window.
- Removed dead components (`DateRangeTabs`, `EmptyState`, `SkeletonLoader`)
  and replaced one-off inline styles with shared utility classes.

### Fixed

- N-day custom ranges now align to calendar days and clip bucket data to the
  requested window on both the API and chart sides.

## [1.2.0] - 2026-12-26

### Added

- `.gitattributes` enforcing LF line endings for dual Windows/Linux checkouts.
- CI runs the backend test suite and the frontend lint/typecheck/build gates
  before any image is built or pushed.
- The test gates also run on pull requests; image builds and pushes stay
  gated to non-PR events.
- `CONTRIBUTING.md` and a pull request template with explicit gate and
  documentation checkboxes.
- `AGENTS.md`: operational reference for coding agents (verified commands,
  test-isolation quirks, architecture notes).
- `CHANGELOG.md` (this file) and a `docs/` topic-page set; the README is now a
  short front door.
- Auto-releases on `main` pushes: when the Unreleased section has entries, CI
  computes the next semver from conventional commits, cuts this changelog
  into a version section, tags `vX.Y.Z`, pushes the images as `vX.Y.Z` +
  `latest`, and publishes the GitHub Release. Hand-cut changelog sections and
  the `workflow_dispatch` flow still work.

### Changed

- Route-level code splitting for the dashboard: initial JavaScript drops from
  700.84 kB to 288.89 kB (gzip 212.96 kB to 94.80 kB); the chart library
  loads only on chart-heavy routes.
- Licensed under the MIT License plus the Commons Clause v1.0 (replaces the
  interim PolyForm Noncommercial 1.0.0 term from earlier in this cycle):
  source-available, use/modify/redistribute allowed, no selling.

### Fixed

- Auth rate limiter is isolated between tests, so the full backend suite
  passes in a fresh process.
- Dev overlay proxy target points at the compose backend service name;
  `*.tsbuildinfo` is ignored.
- README/`.env.example` documentation drift corrected.
- Discovery-review findings resolved: password-reset completion is
  rate-limited, per-IP auth rate limiting works behind the reverse proxy,
  login no longer exposes account status, admin login is brute-force
  protected, settings keys are whitelisted with type validation, user
  deletion records cascade details in the audit log, CSV preview parsing is
  bounded, and startup member sync uses a single query.

## [1.1.3] - 2026-12-03

First tagged release recorded in this changelog. The GitHub release carries
auto-generated notes only; the project history before this point predates
the changelog.
