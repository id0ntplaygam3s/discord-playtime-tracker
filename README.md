# Discord Playtime Tracker

**Self-hosted Discord activity and playtime tracker for private communities.**

[![CI](https://github.com/id0ntplaygam3s/discord-playtime-tracker/actions/workflows/docker.yml/badge.svg)](https://github.com/id0ntplaygam3s/discord-playtime-tracker/actions/workflows/docker.yml)
[![Docker Pulls](https://img.shields.io/docker/pulls/id0ntplaygam3s/discord-playtime-tracker-backend.svg)](https://hub.docker.com/r/id0ntplaygam3s/discord-playtime-tracker-backend)
[![Version](https://img.shields.io/github/v/release/id0ntplaygam3s/discord-playtime-tracker.svg?label=version)](https://github.com/id0ntplaygam3s/discord-playtime-tracker/releases)
[![License: MIT + Commons Clause](https://img.shields.io/badge/license-MIT_+_Commons_Clause-green)](LICENSE)

<img src="docs/images/dashboard-preview.png" alt="Discord Playtime Tracker dashboard preview" width="100%" />

The tracker observes the `playing` presence events of your Discord bot and
turns them into per-user and per-game playtime totals. Combine them with
historical and manual records, and keep every total auditable through source
records and admin audit logs.

Discord activity is not an authoritative playtime source — the
[overview](docs/overview.md) covers what the tracker does and does not do.
The app has no built-in HTTPS: run it behind Tailscale or a reverse proxy,
never exposed directly to the internet.

## Features

- Playtime from Discord `playing` presence events, with bot accounts ignored
- Per-user and per-game totals, active sessions, and daily/weekly/monthly stats
- Historical and manual playtime plus positive/negative adjustments
- Guest, user, and admin access with server-side role/permission enforcement
- Registration requests with admin approval, account lock controls, and a
  self-hosted password-reset workflow
- Steam profile and CSV historical imports (admin-only)
- Runtime settings persisted in PostgreSQL across container restarts
- The bot degrades gracefully: without a token the app still serves manual
  and historical data

## Quick start

1. Create a Discord bot and get your token + guild ID
   ([bot setup](docs/bot-setup.md))
2. Copy `.env.example` to `.env` and fill in the required values
   ([configuration](docs/configuration.md))
3. Pull and start:

   ```bash
   docker compose pull
   docker compose up -d
   ```

4. Open `http://localhost:4091` (or your server IP)

Migrations run automatically on backend startup. The no-clone compose file
and the TrueNAS layout are in the [quickstart](docs/quickstart.md).

## Documentation

| Page | What it covers |
| --- | --- |
| [Overview](docs/overview.md) | What the tracker is and is not, access model, stored data |
| [Quickstart](docs/quickstart.md) | Docker Compose setup, including no-clone and TrueNAS paths |
| [Bot setup](docs/bot-setup.md) | Discord application, intents, token, invite, guild ID |
| [Configuration](docs/configuration.md) | Every environment variable, defaults, the two guild IDs |
| [Usage](docs/usage.md) | First login, dashboard ranges, imports, games admin |
| [Operations](docs/operations.md) | Check services, backup, restore, upgrade, runtime settings |
| [Troubleshooting](docs/troubleshooting.md) | Common failures and how to fix them |
| [Architecture](docs/architecture.md) | Module map, API summary, compose variants, deployments |

## Development

Backend and frontend are independent. The gates:

```bash
# backend — run from backend/
uv run --python 3.13 --with-requirements requirements.txt python -m pytest -q

# frontend — run from frontend/
npm run lint && npm run typecheck && npm run build
```

Conventions live in [CONTRIBUTING.md](CONTRIBUTING.md); the agent reference
(verified invocations, test quirks, CI, releases) is [AGENTS.md](AGENTS.md).

## License

MIT License with the Commons Clause v1.0: use, modify, and redistribute are
allowed; selling is not. See [LICENSE](LICENSE).

Legal: [Terms of Service](TERMS_OF_SERVICE.md) ·
[Privacy Policy](PRIVACY_POLICY.md)
