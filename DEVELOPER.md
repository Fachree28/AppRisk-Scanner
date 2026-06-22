# Developer Guide

## Architecture

- Frontend: Next.js App Router in `frontend/`
- Backend: FastAPI in `backend/`
- ORM: SQLAlchemy
- Production database: PostgreSQL
- Database schema migrations: Alembic
- Backend container: `backend/Dockerfile`

## Local Development With PostgreSQL

From the repository root:

```bash
docker compose up -d db
```

Create `backend/.env` from `backend/.env.example`, then:

```bash
cd backend
python -m venv venv
# Windows
venv\Scripts\activate
pip install -r requirements.txt
alembic upgrade head
python -m uvicorn app.main:app --reload
```

Create `frontend/.env.local`:

```env
NEXT_PUBLIC_API_URL=http://localhost:8000
```

Then:

```bash
cd frontend
pnpm install
pnpm dev
```

## Database Models

Models are defined in:

```text
backend/app/db/models.py
```

Current tables:

- `users`
- `scans`
- `scan_findings`
- `saved_scans`

The `scans.guest_session_id` column protects guest scan access. The `saved_scans` table implements the explicit-save history policy.

## History Business Logic

Read `HISTORY_POLICY.md` before changing scan or history behavior.

Key rule: a completed scan does not appear in history until `POST /api/v1/history/{scan_id}/save` succeeds.

## Alembic Workflow

Apply all included migrations:

```bash
cd backend
alembic upgrade head
```

Current migrations:

```text
0001_initial_schema.py
0002_add_guest_session_id.py
```

After changing SQLAlchemy models:

```bash
alembic revision --autogenerate -m "describe model change"
```

Always review the generated file before applying it:

```bash
alembic upgrade head
```

Check database migration status:

```bash
alembic current
alembic history
```

## Backend Tests

```bash
cd backend
pytest tests/ -q
```

The `test_history_option_b.py` test file verifies that scans are not saved automatically and that guest scans can only be saved from the same guest browser session.

## Frontend Build

```bash
cd frontend
pnpm build
```

## Environment Variables

Backend:

- `APP_ENV`
- `DATABASE_URL`
- `AUTO_CREATE_TABLES`
- `SECRET_KEY`
- `BACKEND_CORS_ORIGINS`
- `TRUSTED_HOSTS`
- `UPLOAD_DIR`
- `MAX_FILE_SIZE`

Frontend:

- `NEXT_PUBLIC_API_URL`

## Production Deployment

Read `DEPLOYMENT.md` for the complete Render PostgreSQL, Render FastAPI, Dockerfile, Alembic, and Vercel deployment procedure.
