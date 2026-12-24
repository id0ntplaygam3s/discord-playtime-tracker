# Operations

Running the stack day to day: health checks, backups and restore, upgrades, the
TrueNAS deployment layout, and database-backed runtime settings.

*Applies to: current `main` (post-v1.1.3).*

## Check services

```bash
docker compose ps
```

## Backups and restore

Backup:

```bash
docker compose exec discord-playtime-tracker-postgres pg_dump -U "$POSTGRES_USER" "$POSTGRES_DB" > backup.sql
```

Restore:

```bash
docker compose exec -T discord-playtime-tracker-postgres psql -U "$POSTGRES_USER" "$POSTGRES_DB" < backup.sql
```

## Upgrade procedure

```bash
git pull
docker compose pull
docker compose up -d
```

Migrations run automatically on startup.

## Upgrade notes

Schema updates are applied automatically on startup through Alembic
(`backend/alembic/versions/`). Migrations preserve existing tracked sessions,
manual records, adjustments, users, games, and the legacy admin login.

User cleanup:

- Admins can delete users from the Users page.
- Deleting a user removes associated tracked sessions/manual records/adjustments via database cascade.

## TrueNAS example

If you are using a TrueNAS dataset layout, this is a working example:

```yaml
services:
  discord-playtime-tracker-backend:
    depends_on:
      discord-playtime-tracker-postgres:
        condition: service_healthy
    env_file:
      - /mnt/Applications/discord-playtime-tracker/config/.env
    environment:
      PYTHONPATH: /app
    healthcheck:
      interval: 20s
      retries: 5
      test:
        - CMD
        - curl
        - '-f'
        - http://localhost:8000/api/health
      timeout: 5s
    image: id0ntplaygam3s/discord-playtime-tracker-backend:latest
    restart: unless-stopped
  discord-playtime-tracker-frontend:
    depends_on:
      discord-playtime-tracker-backend:
        condition: service_healthy
    image: id0ntplaygam3s/discord-playtime-tracker-frontend:latest
    ports:
      - '4091:80'
    restart: unless-stopped
  discord-playtime-tracker-postgres:
    env_file:
      - /mnt/Applications/discord-playtime-tracker/config/.env
    healthcheck:
      interval: 10s
      retries: 5
      test:
        - CMD-SHELL
        - pg_isready -U "$${POSTGRES_USER}" -d "$${POSTGRES_DB}"
      timeout: 5s
    image: postgres:17-alpine
    restart: unless-stopped
    volumes:
      - >-
        /mnt/Applications/discord-playtime-tracker/postgres_data:/var/lib/postgresql/data
```

The standalone TrueNAS compose file (`docker-compose.truenas.yml`) expects
`./config/.env` and a bind-mounted `./postgres_data` directory.

## Runtime settings

Runtime settings are database-backed and editable from `Settings` by authorized
admins.

Examples:

- guest access enabled/disabled
- registration enabled/disabled
- default role for approved registrations
- password policy and lockout controls
- user self-service manual playtime toggles

Secrets remain environment-managed and are not exposed in runtime settings:

- Discord bot token
- database credentials
- JWT secret
- bootstrap admin password

## Next

See [troubleshooting](troubleshooting.md) when something looks wrong, or
[configuration](configuration.md) for the environment variables these commands
reference.
