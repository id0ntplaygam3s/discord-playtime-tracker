# Configuration

All deployment configuration comes from environment variables. Copy
`.env.example` to `.env` and fill in the required values; `.env` is gitignored
and never committed. `.env.example` is the source of truth for key names and
is kept in sync with `backend/app/core/config.py`.

*Applies to: current `main` (post-v1.1.3).*

## Required

| Variable | Description | Example |
|----------|-------------|---------|
| `DISCORD_BOT_TOKEN` | Your Discord bot token from the Developer Portal | `MTIzNDU2Nzg5...` |
| `DISCORD_GUILD_ID` | Discord server ID (snowflake, 17+ digits) | `123456789012345678` |
| `POSTGRES_USER` | PostgreSQL username | `tracker` |
| `POSTGRES_PASSWORD` | PostgreSQL password (use a strong password) | `s3cur3P@ss` |
| `POSTGRES_DB` | PostgreSQL database name | `tracker` |
| `DATABASE_URL` | Full database connection string | `postgresql+psycopg://tracker:s3cur3P@ss@postgres:5432/tracker` |
| `ADMIN_USERNAME` | Bootstrap admin username | `admin` |
| `ADMIN_PASSWORD` | Bootstrap admin password (change after first login) | `Ch@ngeM3` |
| `SECRET_KEY` | JWT signing secret (generate a random string) | `a1b2c3d4e5f6...` |
| `WEB_PORT` | Host port the frontend serves on | `4091` |

## Optional

| Variable | Description | Default |
|----------|-------------|---------|
| `STEAM_API_KEY` | Required only for Steam profile imports | (none) |
| `TIMEZONE` | Server timezone for display | `Europe/London` |
| `LOG_LEVEL` | Backend log level (`DEBUG`/`INFO`/`WARNING`/`ERROR`) | `INFO` |
| `SESSION_RETENTION_DAYS` | Days to keep active sessions | (none - unlimited) |
| `RETENTION_CHECK_INTERVAL_MINUTES` | How often to check for expired sessions | `60` |
| `CORS_ALLOW_ORIGINS` | Comma-separated allowed origins (`*` = any) | `*` |
| `APP_VERSION` | App version string shown by `/api/health` and the dashboard footer. CI bakes the release tag into the image as a build arg; this env var overrides at runtime. | `1.0.0` |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | JWT token expiry time | `720` (12h) |
| `DOCKERHUB_NAMESPACE` | Docker Hub namespace for images | `id0ntplaygam3s` |
| `APP_IMAGE_TAG` | Docker image tag | `latest` |

## The two guild IDs (`VITE_GUILD_ID`)

> **`DISCORD_GUILD_ID` is the Discord snowflake. `VITE_GUILD_ID` is the
> internal database guild ID, NOT the Discord server ID.**

The frontend needs the internal DB guild ID to query the API correctly. If you
don't set this, the API will auto-resolve it when `VITE_GUILD_ID=0`.

**To find your internal guild ID after first start:**

```bash
docker compose exec discord-playtime-tracker-postgres psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "select id, discord_guild_id, name from guilds;"
```

**Recommended:** set `VITE_GUILD_ID=0` initially and let the backend
auto-resolve. Once you know the internal ID, you can set it explicitly.

Note: `VITE_GUILD_ID` is baked into the frontend image at build time (Dockerfile
ARG). The default compose file runs prebuilt images; if you build from source
(`docker-compose.build.yml`) the value is passed through, and changing it
requires a frontend rebuild.

## Where configuration lives

- The backend reads configuration with pydantic-settings
  (`backend/app/core/config.py`): environment variables, with an optional `.env`
  relative to the working directory. In Docker, values arrive via compose
  `environment:` passthrough.
- Secrets remain environment-managed and are never exposed in runtime settings
  (see [operations](operations.md#runtime-settings)).
- Report-only drift check comparing `config.py` settings, `.env.example` keys
  and compose passthrough:

```bash
python3 scripts/report-undocumented-config.py
```

## Next

See [operations](operations.md) for backups and upgrades, or
[usage](usage.md) for the first-login flow.
