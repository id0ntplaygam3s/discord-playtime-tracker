# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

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
