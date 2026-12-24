## What

<!-- one paragraph: what changes and why -->

## Gate

- [ ] Backend: `uv run --python 3.13 --with-requirements requirements.txt python -m pytest -q` (or targeted tests per `AGENTS.md`)
- [ ] Frontend: `npm run lint && npm run typecheck && npm run build`
- [ ] CI note: `docker.yml` re-runs the same gates in its `test` job before build/push

## Checks

- [ ] Invariants intact (secrets env-only; bot degrades gracefully without a
      token; sync SQLAlchemy 2 + psycopg3)
- [ ] No secrets, real guild IDs, tokens or machine names in committed files
- [ ] README + `.env.example` updated if env vars, API or dashboard changed
- [ ] `.env.example` key names match `backend/app/core/config.py`