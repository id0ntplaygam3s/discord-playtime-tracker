# Quickstart

Get a stack running in minutes with Docker Compose. Migrations run
automatically on backend startup.

*Applies to: current `main` (post-v1.1.3).*

## Prerequisites

- Linux server/VPS (recommended) with Docker Engine + Compose plugin
- Discord bot token and guild ID (see [bot setup](bot-setup.md))
- Private access path (for example Tailscale)

> **Security note:** This app has no built-in HTTPS. Never expose the dashboard
> directly to the internet. Use Tailscale, a reverse proxy with Let's Encrypt,
> or another secure tunnel.

## TL;DR

1. [Create a Discord bot](bot-setup.md) and get your token + guild ID
2. Copy `.env.example` to `.env` and fill in the required values (see
   [configuration](configuration.md))
3. Run `docker compose up -d`
4. Open `http://localhost:4091` (or your server IP)

## Repository install (clone + compose files)

Use this path if you want local project files and the repository-managed
compose variants.

1. Clone and enter the project:

```bash
git clone https://github.com/id0ntplaygam3s/discord-playtime-tracker.git
cd discord-playtime-tracker
```

2. Copy the environment template and fill in the required values:

```bash
cp .env.example .env
```

> **Tip:** Generate a secure `SECRET_KEY` with:
> `python -c "import secrets; print(secrets.token_urlsafe(32))"`

3. Pull and start:

```bash
docker compose pull
docker compose up -d
```

Migrations run automatically on startup.

## Quick install (no clone, public images)

This is the quickest path if you just want the app running and do not need the
repository locally.

1. Create an app directory with `config` and `postgres_data` folders.
2. Create `config/.env` and fill the required environment variables (see
   [configuration](configuration.md)).
3. Create a `docker-compose.yml` file like this:

```yaml
services:
  discord-playtime-tracker-backend:
    image: id0ntplaygam3s/discord-playtime-tracker-backend:latest
    restart: unless-stopped
    depends_on:
      discord-playtime-tracker-postgres:
        condition: service_healthy
    env_file:
      - ./config/.env
    environment:
      PYTHONPATH: /app
    healthcheck:
      test: ["CMD", "curl", "-f", "http://localhost:8000/api/health"]
      interval: 20s
      timeout: 5s
      retries: 5

  discord-playtime-tracker-frontend:
    image: id0ntplaygam3s/discord-playtime-tracker-frontend:latest
    restart: unless-stopped
    depends_on:
      discord-playtime-tracker-backend:
        condition: service_healthy
    ports:
      - "4091:80"

  discord-playtime-tracker-postgres:
    image: postgres:17-alpine
    restart: unless-stopped
    env_file:
      - ./config/.env
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U \"$${POSTGRES_USER}\" -d \"$${POSTGRES_DB}\""]
      interval: 10s
      timeout: 5s
      retries: 5
    volumes:
      - ./postgres_data:/var/lib/postgresql/data
```

4. Start the services:

```bash
docker compose pull
docker compose up -d
```

Migrations run automatically on startup.

5. Check health:

```bash
curl -fsS http://localhost:4091/api/health
```

6. Open the dashboard at `http://SERVER-IP:4091`.

## Next

Sign in per [usage](usage.md#first-login), or set up the Discord bot per
[bot setup](bot-setup.md).
