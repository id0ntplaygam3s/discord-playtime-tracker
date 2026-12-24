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
- `frontend/dist/` and `frontend/tsconfig.tsbuildinfo` are both gitignored build artifacts (tsbuildinfo untracked since commit `b2814d1`; `git ls-files` confirms).

## Test quirks (verified)

- The old "22 of 36 fail in a fresh process" problem is FIXED: `backend/tests/conftest.py` has an autouse `_reset_rate_limiters` fixture (added with commit `fcc5273`). The underlying trap remains: `backend/app/core/rate_limiter.py` is a module-level in-memory singleton (5 logins / 60 s per client IP) and every TestClient shares IP `testclient` — any new login-ish test must rely on that fixture (reset before AND after each case), or it will 429 later tests with `KeyError: 'access_token'`.
- Suite = 68 tests in 11 files (2026-12-24: 36 baseline + 32 regression tests added with the
  `_discovery/FINDINGS.md` fixes — test_playtime_stats 5, test_proxy_headers 1, test_password_reset
  5, test_login_enumeration 5, test_admin_lockout 4, test_user_deletion 2, test_settings_validation
  4, test_member_sync 2, test_management grew 12→16, test_api 17, test_authz_accounts 7). Verified
  68/68 on this host 2026-12-24 via the uv invocation above. CI gates every push on the full suite
  (see CI section).
- Tests need no Postgres, Docker, or bot: `backend/tests/conftest.py` sets `DATABASE_URL=sqlite+pysqlite:///:memory:` and `TESTING=1`. `TESTING=1` swaps in a `DisabledBotManager` and skips DB seeding/bot startup (`backend/app/main.py` lifespan).

## Architecture notes

- Migrations auto-run on backend startup (`run_migrations()` in `backend/app/main.py` lifespan → `alembic upgrade head`). `backend/alembic/env.py` requires `DATABASE_URL` in the environment, so any manual alembic invocation must export it. Versions: `backend/alembic/versions/` (0001–0006; 0004 password-reset `token_lookup`, 0005 admin lockout columns, 0006 `steam_import` audit action — the CHECK-constraint migrations are Postgres-only by design, sqlite keeps older embedded CHECKs).
- DB layer is sync SQLAlchemy 2 with psycopg3: `postgresql+psycopg://` is now consistent across `.env.example`, `requirements.txt`, and the README (the old README `asyncpg` example was fixed in commit `6fd3cf5`).
- Two distinct guild IDs: `DISCORD_GUILD_ID` is the Discord snowflake; API calls use the internal `guilds.id` (usually 1). `VITE_GUILD_ID` is the internal ID and is baked into the frontend at image build time (Dockerfile ARG) — changing it requires a frontend rebuild. `0`/unset triggers backend auto-resolution via `resolve_guild_id()` in `backend/app/api/guilds.py`.
- Auth: JWT bearer signed with `SECRET_KEY`. Bootstrap admin comes from `ADMIN_USERNAME`/`ADMIN_PASSWORD` env and is seeded on startup; user accounts, RBAC, and runtime settings live in the DB (admin Settings page). Secrets stay env-only, never in runtime settings.
- The bot degrades gracefully: without `DISCORD_BOT_TOKEN`/`DISCORD_GUILD_ID`, `BotManager.start()` is a no-op and the app still serves manual/historical data.
- Config is pydantic-settings (`backend/app/core/config.py`): env vars, optional `.env` relative to CWD; in Docker, values arrive via compose `environment:` passthrough.
- FIXED (2026-12-24, was FINDINGS H2): the backend Dockerfile CMD now runs uvicorn with `--proxy-headers --forwarded-allow-ips "*"`, so `request.client.host` reflects the real client behind the nginx proxy and the in-memory auth rate limiter (5 logins/60 s per IP, `app/core/rate_limiter.py`) keys per-client again. `"*"` is safe because the backend is only reachable via nginx inside the compose network; the dev overlay runs uvicorn directly (no proxy) and is unaffected. Regression test: `backend/tests/test_proxy_headers.py`.

## Compose variants

- `docker-compose.yml` — default; pulls public images (`${DOCKERHUB_NAMESPACE:-id0ntplaygam3s}/...`), reads root `.env`.
- `docker-compose.build.yml` — source-build overlay: `docker compose -f docker-compose.yml -f docker-compose.build.yml up -d --build`.
- `docker-compose.dev.yml` — dev overlay: backend `--reload` + bind mount, vite dev server on :5173. The old proxy-target gotcha is FIXED: `frontend/vite.config.ts` now targets `http://discord-playtime-tracker-backend:8000` (the compose service name), commit `b2814d1`.
- `docker-compose.truenas.yml` — standalone TrueNAS variant (not an overlay): expects `./config/.env` and bind-mounted `./postgres_data`.
- The frontend container is nginx serving the built SPA and proxying `/api/` to the backend; exposed port comes from `WEB_PORT`.

## CI

- `.github/workflows/docker.yml` builds/pushes multi-arch images to Docker Hub on push to `main`, releases, and manual dispatch. Since commit `477f262` it has a `test` job (backend `python -m pytest -q`; frontend `npm run lint && npm run typecheck && npm run build`) and the build/push jobs declare `needs: [detect-changes, test]` — green CI now gates on tests and checks. (The old "runs no tests" note is stale.)

## Secrets

- Root `.env` contains live credentials (gitignored). Never print, log, or commit it; check `.env.example` for key names.
