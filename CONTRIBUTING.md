# Contributing

Discord Playtime Tracker is a self-hosted Docker Compose stack: a FastAPI
backend + Discord presence bot (`backend/`), a React/TypeScript/Vite dashboard
(`frontend/`), and PostgreSQL 17. Contributions are welcome as pull requests
from a branch off `main`.

## Build and test

Backend and frontend are independent. `AGENTS.md` is the full operational
reference (verified invocations, test-isolation quirks, toolchain versions);
the gates are:

```sh
# backend — run from backend/; the `app` package is only importable from there
uv run --python 3.13 --with-requirements requirements.txt python -m pytest -q

# frontend — run from frontend/
npm run lint && npm run typecheck && npm run build
```

- The full backend suite can fail in a fresh process because of the shared
  rate-limiter singleton (see `AGENTS.md` → "Test quirks"). Run targeted
  tests and don't treat that as a regression from your change.
- CI (`.github/workflows/docker.yml`) builds and pushes images but runs **no
  tests or lint** — a green CI says nothing about the suite. Run the commands
  above and note the result in the PR.

## Conventions

- Commit subjects: `<area>: <what>` (e.g. `fix: ...`, `feat: ...`, `docs: ...`,
  `ci: ...`, `chore: ...`), imperative mood, max 72 characters. No test-run
  narration, branch/commit hashes, or machine names, IPs or hostnames in
  commit messages.
- Keep the invariants in `AGENTS.md`: secrets stay env-only (never in runtime
  settings or logs); the bot degrades gracefully without a token; the DB layer
  is sync SQLAlchemy 2 + psycopg3; `VITE_GUILD_ID` is baked into the frontend
  at build time.
- No secrets in the repo. Committed config carries only env-var *names* or
  neutral placeholders. The root `.env` holds live credentials and is
  gitignored — never print, log or commit it.
- `.env.example` is the source of truth for key names; keep it in sync (and
  matching `backend/app/core/config.py`) when you add, rename or remove a
  variable.

## Pull requests

- One logical change per PR.
- Run the backend + frontend gates above; state the result and anything you
  could not verify in the PR description.
- Update the README and `.env.example` when env vars, API routes or the
  dashboard change.
- `main` is not branch-protected (the owner commits directly), but keep history
  linear and never force-push it; outside changes go through a branch + PR.