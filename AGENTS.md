# AGENTS.md

Discord Playtime Tracker: self-hosted Docker Compose stack — FastAPI backend + Discord presence bot (`backend/`), React/TS/Vite dashboard (`frontend/`), PostgreSQL 17. No workspace tooling; backend and frontend are independent.

## Commands

Backend (run from `backend/` — the `app` package is only importable from there):
- Tests: `python -m pytest -q` from `backend/`. Plain `pytest` fails with `ModuleNotFoundError: No module named 'app'`.
- Host python is 3.14 but the image targets 3.13; verified working invocation:
  `uv run --python 3.13 --with-requirements requirements.txt python -m pytest -q`
- No ruff/lint config exists in the repo; don't claim a backend lint step.

Frontend (run from `frontend/`): `npm run lint`, `npm run typecheck`, `npm run build` (all verified passing 2026-12-11).
- If `npm run build` fails with `Cannot find module @rollup/rollup-linux-x64-gnu`: `node_modules` holds Windows-only rollup binaries (repo lives on a BitLocker mount also used from Windows). Fix: `npm ci` (verified).
- `frontend/dist/` is a gitignored build artifact; `frontend/tsconfig.tsbuildinfo` is tracked in git.

## Test quirks (verified)

- The full suite fails in a fresh process (22 of 36). Root cause: `backend/app/core/rate_limiter.py` is a module-level in-memory singleton (5 logins / 60 s per client IP); every TestClient shares IP `testclient`, so later logins get 429 and tests die with `KeyError: 'access_token'`. The limiter was introduced in commit `15217c1`. Individual tests/files pass — run targeted tests and don't treat this as a regression from your change.
- Tests need no Postgres, Docker, or bot: `backend/tests/conftest.py` sets `DATABASE_URL=sqlite+pysqlite:///:memory:` and `TESTING=1`. `TESTING=1` swaps in a `DisabledBotManager` and skips DB seeding/bot startup (`backend/app/main.py` lifespan).

## Architecture notes

- Migrations auto-run on backend startup (`run_migrations()` in `backend/app/main.py` lifespan → `alembic upgrade head`). `backend/alembic/env.py` requires `DATABASE_URL` in the environment, so any manual alembic invocation must export it. Versions: `backend/alembic/versions/` (0001–0003).
- DB layer is sync SQLAlchemy 2 with psycopg3 (`postgresql+psycopg://...` in `.env.example`). The README's `asyncpg` example is wrong; trust `.env.example` and `requirements.txt`.
- Two distinct guild IDs: `DISCORD_GUILD_ID` is the Discord snowflake; API calls use the internal `guilds.id` (usually 1). `VITE_GUILD_ID` is the internal ID and is baked into the frontend at image build time (Dockerfile ARG) — changing it requires a frontend rebuild. `0`/unset triggers backend auto-resolution via `resolve_guild_id()` in `backend/app/api/guilds.py`.
- Auth: JWT bearer signed with `SECRET_KEY`. Bootstrap admin comes from `ADMIN_USERNAME`/`ADMIN_PASSWORD` env and is seeded on startup; user accounts, RBAC, and runtime settings live in the DB (admin Settings page). Secrets stay env-only, never in runtime settings.
- The bot degrades gracefully: without `DISCORD_BOT_TOKEN`/`DISCORD_GUILD_ID`, `BotManager.start()` is a no-op and the app still serves manual/historical data.
- Config is pydantic-settings (`backend/app/core/config.py`): env vars, optional `.env` relative to CWD; in Docker, values arrive via compose `environment:` passthrough.

## Compose variants

- `docker-compose.yml` — default; pulls public images (`${DOCKERHUB_NAMESPACE:-id0ntplaygam3s}/...`), reads root `.env`.
- `docker-compose.build.yml` — source-build overlay: `docker compose -f docker-compose.yml -f docker-compose.build.yml up -d --build`.
- `docker-compose.dev.yml` — dev overlay: backend `--reload` + bind mount, vite dev server on :5173. Gotcha: the vite proxy target is `http://backend:8000` but the compose service is named `discord-playtime-tracker-backend`, so the dev proxy does not resolve as-is.
- `docker-compose.truenas.yml` — standalone TrueNAS variant (not an overlay): expects `./config/.env` and bind-mounted `./postgres_data`.
- The frontend container is nginx serving the built SPA and proxying `/api/` to the backend; exposed port comes from `WEB_PORT`.

## CI

- `.github/workflows/docker.yml` builds/pushes multi-arch images to Docker Hub on push to `main`, releases, and manual dispatch. It runs no tests or lint — green CI says nothing about `pytest` or `npm run lint`.

## Secrets

- Root `.env` contains live credentials (gitignored). Never print, log, or commit it; check `.env.example` for key names.
