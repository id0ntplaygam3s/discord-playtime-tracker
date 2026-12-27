# AGENTS.md

Discord Playtime Tracker: self-hosted Docker Compose stack — FastAPI backend + Discord presence bot (`backend/`), React/TS/Vite dashboard (`frontend/`), PostgreSQL 17. No workspace tooling; backend and frontend are independent.

## Commits and PR titles

- Subject: `<area>: <what>`, imperative mood, max 72 characters. Areas in use: `fix`, `feat`, `docs`, `ci`, `chore`, `perf`, `release`; scopes: `(ui)`, `(dashboard)`, `(rbac)`.
- Body: durable what/why only — no test-run narration or counts, no commit/branch hashes, no machine names, IPs or hostnames.
- PR titles follow the same shape. Keep existing `(#NN)` squash suffixes; never invent them.

## Pull request description

- Template: `.github/pull_request_template.md` (What / Gate / Checks).
- Fill the Gate checkboxes with the commands you actually ran; state anything you could not verify.
- The docs checkbox applies whenever env vars, API or dashboard change — see the routing table below.

## Documentation routing

| Change | Update |
| --- | --- |
| env var added/renamed/removed | `.env.example` + `docs/configuration.md` |
| API route | `docs/architecture.md` (API summary) |
| dashboard behavior | `docs/usage.md` |
| deployment or operations procedure | `docs/quickstart.md`, `docs/operations.md` |
| concept, permission or limitation | `docs/overview.md` |
| new failure mode | `docs/troubleshooting.md` |
| verified agent gotcha | this file |
| notable change | `CHANGELOG.md` (Unreleased section) |

## Checks (verified)

Backend (run from `backend/` — the `app` package is only importable from there):
- Tests: `python -m pytest -q` from `backend/`. Plain `pytest` fails with `ModuleNotFoundError: No module named 'app'`.
- Host python is 3.14 but the image targets 3.13; verified working invocation:
  `uv run --python 3.13 --with-requirements requirements.txt python -m pytest -q`
- No ruff/lint config exists in the repo; don't claim a backend lint step.

Frontend (run from `frontend/`): `npm run lint`, `npm run typecheck`, `npm run build` (all verified passing 2026-12-24).
- If `npm run build` fails with `Cannot find module @rollup/rollup-linux-x64-gnu`: `node_modules` holds Windows-only rollup binaries (repo lives on a BitLocker mount also used from Windows). Fix: `npm ci` (verified).
- `frontend/dist/` and `frontend/tsconfig.tsbuildinfo` are both gitignored build artifacts (`git ls-files` confirms).

Test isolation (verified):
- The suite passes in a fresh process: `backend/tests/conftest.py` has an autouse `_reset_rate_limiters` fixture. The underlying trap remains: `backend/app/core/rate_limiter.py` is a module-level in-memory singleton (5 logins / 60 s per client IP) and every TestClient shares IP `testclient` — any new login-ish test must rely on that fixture (reset before AND after each case), or it will 429 later tests with `KeyError: 'access_token'`.
- Suite = 79 tests in 12 files (verified 2026-12-26). CI's `test` job runs this suite on every push to `main` and on every pull request (see CI section).
- Tests need no Postgres, Docker, or bot: `backend/tests/conftest.py` sets `DATABASE_URL=sqlite+pysqlite:///:memory:` and `TESTING=1`. `TESTING=1` swaps in a `DisabledBotManager` and skips DB seeding/bot startup (`backend/app/main.py` lifespan).

Config drift check (report-only, not in CI): `python3 scripts/report-undocumented-config.py` compares the `config.py` aliases, `.env.example` keys and compose passthrough and prints drift findings.

## Releases

- Pushes to `main` auto-cut a release: when `CHANGELOG.md` has Unreleased entries, the `prepare-release` job's `Prepare release` step computes the next semver from the conventional-commit subjects since the latest `v*` tag (breaking `!` -> major, `feat` -> minor, else patch), moves the Unreleased entries into a `## [X.Y.Z] - <date>` section, commits it to main (`release: vX.Y.Z [skip ci]`), tags `vX.Y.Z`, and the same run pushes the images as `vX.Y.Z` + `latest` and publishes the GitHub Release. The Release is created with `GITHUB_TOKEN`, so its `published` event does not re-trigger the workflow (GitHub's recursion guard) — the versioned image tags come from the auto-cut run itself. A Release published manually from the web UI still fires the `release: published` build.
- With nothing in Unreleased, a main push keeps the old `YYYYMMDD-<sha>` image tags and cuts no release. A hand-cut changelog section also works: the top versioned section with no GitHub Release yet gets tagged and published by the same step.
- Manual flows are unchanged: publishing a GitHub Release manually (or `workflow_dispatch` with a `tag` input) builds for the tag and publishes the Release; pushing a `v*` tag alone still triggers nothing.
- `Prepare release` checks out with `fetch-depth: 0` and re-points at the current `origin/main` tip before cutting, so re-runs release the current main, not a stale event checkout.
- Pre-release checklist: backend pytest and frontend gates pass; `docker compose build` passes; `docker compose up -d` healthy; `/api/health` returns OK; guest and admin auth flows both work.

## Hard rules

- Secrets stay env-only: never in runtime settings, logs, or committed files. Root `.env` holds live credentials (gitignored) — never print, log, or commit it; check `.env.example` for key names.
- The bot degrades gracefully: without `DISCORD_BOT_TOKEN`/`DISCORD_GUILD_ID`, `BotManager.start()` is a no-op and the app still serves manual/historical data.
- The DB layer is sync SQLAlchemy 2 with psycopg3 (`postgresql+psycopg://`).
- sqlite never enforces FKs (no `PRAGMA foreign_keys`), so routes that delete a parent row clear children explicitly (e.g. `DELETE /api/games/{game_id}` clears sessions, manual entries, adjustments, aliases and dangling `canonical_game_id` references); only Postgres applies the DDL-level RESTRICT/CASCADE/SET NULL.
- Two distinct guild IDs: `DISCORD_GUILD_ID` is the Discord snowflake; API calls use the internal `guilds.id` (usually 1). `VITE_GUILD_ID` is the internal ID, baked into the frontend at image build time (Dockerfile ARG, default `0` = auto-resolve via `resolve_guild_id()` in `backend/app/api/guilds.py`) — changing it requires a frontend rebuild.
- Migrations auto-run on backend startup (`run_migrations()` in `backend/app/main.py` lifespan → `alembic upgrade head`). `backend/alembic/env.py` requires `DATABASE_URL` in the environment, so export it for any manual alembic invocation.
- LF line endings are enforced via `.gitattributes`; CRLF-normalization warnings on dual-platform checkouts are expected — don't fight them.

## Architecture notes

- The backend Dockerfile CMD runs uvicorn with `--proxy-headers --forwarded-allow-ips "*"`, so `request.client.host` reflects the real client behind the nginx proxy and the in-memory auth rate limiter (5 logins/60 s per IP, `app/core/rate_limiter.py`) keys per-client again. `"*"` is safe because the backend is only reachable via nginx inside the compose network; the dev overlay runs uvicorn directly (no proxy) and is unaffected. Regression test: `backend/tests/test_proxy_headers.py`.
- Auth: JWT bearer signed with `SECRET_KEY`. Bootstrap admin comes from `ADMIN_USERNAME`/`ADMIN_PASSWORD` env and is seeded on startup; user accounts, RBAC, and runtime settings live in the DB (admin Settings page). Secrets stay env-only, never in runtime settings.
- Config is pydantic-settings (`backend/app/core/config.py`): env vars, optional `.env` relative to CWD; in Docker, values arrive via compose `environment:` passthrough.
- Alembic versions live in `backend/alembic/versions/`; the CHECK-constraint migrations are Postgres-only by design, sqlite keeps older embedded CHECKs.

## Compose variants

- `docker-compose.yml` — default; pulls public images (`${DOCKERHUB_NAMESPACE:-id0ntplaygam3s}/...`), reads root `.env`.
- `docker-compose.build.yml` — source-build overlay: `docker compose -f docker-compose.yml -f docker-compose.build.yml up -d --build`.
- `docker-compose.dev.yml` — dev overlay: backend `--reload` + bind mount, vite dev server on :5173. The vite proxy targets `http://discord-playtime-tracker-backend:8000` (the compose service name).
- `docker-compose.truenas.yml` — standalone TrueNAS variant (not an overlay): expects `./config/.env` and bind-mounted `./postgres_data`.
- The frontend container is nginx serving the built SPA and proxying `/api/` to the backend; exposed port comes from `WEB_PORT`.

## CI

- `.github/workflows/docker.yml` builds/pushes multi-arch images to Docker Hub on push to `main`, releases, and manual dispatch; pull requests run only the gates. It has a `test` job (backend `python -m pytest -q`; frontend `npm run lint && npm run typecheck && npm run build`) that runs on pushes, pull requests, releases and dispatch. The build side is split: `prepare-release` (push events only) cuts the release and resolves the image tag; `build-amd64` (ubuntu-latest) and `build-arm64` (ubuntu-24.04-arm) build each component on its native architecture runner — no QEMU — pushing `<tag>-amd64` / `<tag>-arm64` staging images; `publish` merges the two staging manifests into the final `<tag>` + `latest` tags and creates the GitHub Release. All build-side jobs skip `pull_request` events, so PRs never build or push images. Every push to `main` rebuilds and republishes both images — with a versioned `vX.Y.Z` + `latest` tag pair when `Prepare release` cut a release, else `date-sha` + `latest` (see Releases); `detect-changes` only narrows components for dispatch/release events. Do not reintroduce QEMU for the arm64 side: QEMU-emulated arm64 `npm install` in the frontend build stalls indefinitely (observed 2026-12 after a GitHub runner infra change; the same workflow built arm64 fine days earlier).
