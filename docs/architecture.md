# Architecture

Module map, runtime shape, API summary and deployment variants for the stack.

*Applies to: current `main` (post-v1.1.3).*

## Stack

- Backend: FastAPI, SQLAlchemy, Alembic, discord.py
- Database: PostgreSQL 17
- Frontend: React + TypeScript + Vite + Recharts
- Deployment: Docker Compose

## Repository layout

- `backend/`: API, bot, services, models, migrations, tests
  - `app/api/`: HTTP routes; `app/bot/`: Discord presence bot; `app/core/`:
    config, rate limiter, security; `app/db/`, `app/models/`, `app/schemas/`:
    data layer; `app/services/`, `app/workers/`: business logic and background
    work; `alembic/`: migrations; `tests/`: pytest suite
- `frontend/`: dashboard SPA (`src/api`, `src/charts`, `src/components`,
  `src/context`, `src/hooks`, `src/layouts`, `src/pages`, `src/types`,
  `src/utils`)
- `docker-compose.yml`: default public-image deployment
- `docker-compose.build.yml`: local source build override
- `docker-compose.dev.yml`: local development override (reload + vite dev server)
- `docker-compose.truenas.yml`: TrueNAS-style deployment using `config/.env` and bind-mounted postgres data
- `.env.example`: environment template (source of truth for key names)

## Runtime shape

- The frontend container is nginx serving the built SPA and proxying `/api/` to
  the backend; the exposed port comes from `WEB_PORT`.
- The backend runs uvicorn with `--proxy-headers --forwarded-allow-ips "*"`, so
  the real client IP reaches the in-memory auth rate limiter behind the nginx
  proxy. `"*"` is safe because the backend is only reachable via nginx inside
  the compose network.
- Migrations auto-run on backend startup (`run_migrations()` in the app
  lifespan → `alembic upgrade head`).
- The bot degrades gracefully: without `DISCORD_BOT_TOKEN`/`DISCORD_GUILD_ID`,
  bot startup is a no-op and the app still serves manual/historical data.
- Auth is JWT bearer signed with `SECRET_KEY`. The bootstrap admin comes from
  `ADMIN_USERNAME`/`ADMIN_PASSWORD` env and is seeded on startup; user accounts,
  RBAC, and runtime settings live in the database.
- The DB layer is sync SQLAlchemy 2 with psycopg3
  (`postgresql+psycopg://`).
- Config is pydantic-settings (`backend/app/core/config.py`); see
  [configuration](configuration.md).

## API summary

- `GET /api/health`
- `POST /api/auth/login`
- `POST /api/auth/guest`
- `GET /api/auth/me`
- `GET /api/system/status`
- `GET /api/stats/overview`
- `GET /api/stats/games`
- `GET /api/stats/users`
- `GET /api/stats/daily`
- `GET /api/stats/weekly`
- `GET /api/stats/monthly`
- `GET /api/activity/recent`
- `GET /api/activity/active`
- `GET /api/users/{user_id}`
- `GET /api/users/{user_id}/games`
- `GET /api/users/{user_id}/sessions`
- `GET /api/games/{game_id}`
- `GET /api/games/{game_id}/users`
- `GET /api/games/{game_id}/sessions`
- `DELETE /api/games/{game_id}`
- `POST /api/management/steam/preview`
- `POST /api/management/steam/import`

OpenAPI docs: `/docs`.

## Compose variants

- `docker-compose.yml` — default; pulls public images
  (`${DOCKERHUB_NAMESPACE:-id0ntplaygam3s}/...`), reads root `.env`.
- `docker-compose.build.yml` — source-build overlay:
  `docker compose -f docker-compose.yml -f docker-compose.build.yml up -d --build`.
- `docker-compose.dev.yml` — dev overlay: backend `--reload` + bind mount, vite
  dev server on :5173, proxying to the compose backend service name.
- `docker-compose.truenas.yml` — standalone TrueNAS variant (not an overlay):
  expects `./config/.env` and bind-mounted `./postgres_data`.

## Alternative deployments

Manual build from source:

```bash
docker compose -f docker-compose.yml -f docker-compose.build.yml up -d --build
```

TrueNAS-style deployment:

```bash
docker compose -f docker-compose.truenas.yml --env-file ./config/.env pull
docker compose -f docker-compose.truenas.yml --env-file ./config/.env up -d
```

The TrueNAS compose file expects `./config/.env` and a `./postgres_data`
directory for PostgreSQL persistence.

Maintainer-only publish flow:

```bash
docker build -t <dockerhub-user>/discord-playtime-tracker-backend:<tag> ./backend
docker build -t <dockerhub-user>/discord-playtime-tracker-frontend:<tag> ./frontend
docker push <dockerhub-user>/discord-playtime-tracker-backend:<tag>
docker push <dockerhub-user>/discord-playtime-tracker-frontend:<tag>
```

## Tailscale deployment model

Recommended access model:

- Linux server
- Docker Compose stack
- Frontend on `WEB_PORT`
- Tailscale private network access

Do not expose PostgreSQL publicly. Use Tailscale ACLs to restrict dashboard
access.

## Development

Gates and house rules live in [CONTRIBUTING.md](../CONTRIBUTING.md); the
verified invocations, test-isolation quirks and CI details live in
[AGENTS.md](../AGENTS.md).

## Next

Run a stack per the [quickstart](quickstart.md); day-2 flows are covered in
[operations](operations.md).
