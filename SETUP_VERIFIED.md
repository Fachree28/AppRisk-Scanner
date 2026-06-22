# Setup Verification

## Frontend

Verified command:

```bash
pnpm build
```

Result: successful production build.

## Backend

Verified command:

```bash
pytest tests/ -q
```

Result: 15 tests passed.

## Alembic

Verified commands:

```bash
alembic upgrade head
alembic current
```

Result: initial schema migration reached `0001_initial_schema (head)`.

## Production Setup

The production path uses PostgreSQL, Alembic, Docker, Render, and Vercel. See `DEPLOYMENT.md` for the full procedure.
