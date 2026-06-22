# AppRisk Scanner Deployment Guide

This guide prepares the monorepo for a hosted deployment with:

- **Frontend:** Next.js on Vercel
- **Backend API:** FastAPI on Render
- **Database:** Managed PostgreSQL on Render
- **Database migrations:** Alembic
- **Backend container:** Dockerfile in `backend/`

The architecture is intentionally split so the frontend and backend can scale independently. Uploaded raw files are processed in temporary storage and deleted after analysis. Only account data, file metadata, findings, scores, and scan history explicitly selected by the user are stored in PostgreSQL.

## 1. Important Concepts

### PostgreSQL

PostgreSQL is the production database. It stores users, hashed passwords, scan metadata, findings, and saved history. Do not use a local SQLite file as the production database because a hosted application needs a database service that persists independently from backend restarts and redeployments.

### Alembic

Alembic is the database migration tool used with SQLAlchemy. A migration is a versioned script that changes the database schema. Instead of manually creating tables on every deployment, Alembic applies only the required schema changes.

Current migrations:

```text
backend/alembic/versions/0001_initial_schema.py
backend/alembic/versions/0002_add_guest_session_id.py
```

Common commands:

```bash
alembic upgrade head
alembic current
alembic history
alembic revision --autogenerate -m "describe change"
```

### Dockerfile

A Dockerfile describes how to build a repeatable backend container image. The included backend Dockerfile:

1. Starts from Python 3.12.
2. Installs dependencies from `requirements.txt`.
3. Copies the FastAPI application and Alembic files.
4. Runs as a non-root user.
5. Applies migrations and starts Uvicorn.

### Production configuration

Production configuration means values that change between local development and the hosted application, such as database URLs, secret keys, frontend domains, and upload paths. These values are stored as environment variables in Render and Vercel rather than committed to GitHub.

## 2. Local PostgreSQL Setup With Docker

Docker is optional for local development, but it is the simplest way to run PostgreSQL without installing PostgreSQL manually.

### Step 1 — Install and start Docker Desktop

Install Docker Desktop for Windows and wait until Docker reports that the engine is running.

### Step 2 — Start PostgreSQL

From the repository root:

```bash
docker compose up -d db
```

The included `docker-compose.yml` creates:

```text
Database: apprisk
User:     apprisk
Password: apprisk
Port:     5432
```

### Step 3 — Create backend environment file

Copy:

```text
backend/.env.example
```

into:

```text
backend/.env
```

Use:

```env
APP_ENV=development
DATABASE_URL=postgresql+psycopg://apprisk:apprisk@localhost:5433/apprisk
AUTO_CREATE_TABLES=false
SECRET_KEY=replace-with-a-long-random-secret-at-least-32-characters
BACKEND_CORS_ORIGINS=["http://localhost:3000"]
TRUSTED_HOSTS=["localhost","127.0.0.1"]
UPLOAD_DIR=./uploads
MAX_FILE_SIZE=5368709120
```

Generate a secret key:

```bash
python -c "import secrets; print(secrets.token_urlsafe(48))"
```

### Step 4 — Install backend dependencies and apply migrations

```bash
cd backend
python -m venv venv
# Windows Command Prompt
venv\Scripts\activate
# Windows PowerShell
# .\venv\Scripts\Activate.ps1

pip install -r requirements.txt
alembic upgrade head
python -m uvicorn app.main:app --reload
```

Verify:

```text
http://localhost:8000/health
http://localhost:8000/docs
```

### Step 5 — Start the frontend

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

Open:

```text
http://localhost:3000
```

## 3. Alembic Workflow After Future Database Changes

Only create a migration after changing SQLAlchemy models in `backend/app/db/models.py`.

Example: after adding a new column, run:

```bash
cd backend
alembic revision --autogenerate -m "add example field"
```

Open the generated file and review it. Alembic autogenerate creates candidate operations, but it cannot understand every intended data change automatically.

Apply the migration:

```bash
alembic upgrade head
```

Check the current database version:

```bash
alembic current
```

View migration history:

```bash
alembic history
```

Rollback one revision during development only:

```bash
alembic downgrade -1
```

Do not casually downgrade a production database without a backup and a clear rollback plan.

## 4. Deploy the Backend and PostgreSQL to Render

### Option A — Render Blueprint

The repository includes `render.yaml` at the root. This file defines a Render web service and PostgreSQL database.

1. Push the repository to GitHub.
2. Create a Render account and connect GitHub.
3. In Render, create a new Blueprint and select the repository.
4. Render reads `render.yaml`.
5. When prompted, set these values:

```text
SECRET_KEY
BACKEND_CORS_ORIGINS
TRUSTED_HOSTS
```

Use values similar to:

```text
SECRET_KEY=<long random secret>
BACKEND_CORS_ORIGINS=["https://your-frontend.vercel.app"]
TRUSTED_HOSTS=["your-backend.onrender.com"]
```

Render provides `DATABASE_URL` automatically from the managed PostgreSQL database defined in `render.yaml`.

The included backend startup command runs:

```bash
alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port $PORT
```

### Option B — Manual Render Dashboard Setup

1. Create a new Render PostgreSQL database.
2. Create a new Web Service from the same Git repository.
3. Set the service Root Directory to `backend`.
4. Select Docker as the runtime.
5. Set the health check path to `/health`.
6. Add environment variables:

```text
APP_ENV=production
DATABASE_URL=<Render PostgreSQL connection string>
AUTO_CREATE_TABLES=false
SECRET_KEY=<long random secret>
BACKEND_CORS_ORIGINS=["https://your-frontend.vercel.app"]
TRUSTED_HOSTS=["your-backend.onrender.com"]
UPLOAD_DIR=/tmp/apprisk_uploads
MAX_FILE_SIZE=5368709120
```

7. Deploy the service.
8. Confirm these URLs work:

```text
https://your-backend.onrender.com/health
https://your-backend.onrender.com/docs
```

## 5. Deploy the Frontend to Vercel

1. Push the repository to GitHub.
2. Import the repository into Vercel.
3. Set the Vercel Root Directory to `frontend`.
4. Add the environment variable:

```text
NEXT_PUBLIC_API_URL=https://your-backend.onrender.com
```

5. Deploy the frontend.
6. Copy the final Vercel URL.
7. Return to Render and update `BACKEND_CORS_ORIGINS` to the exact Vercel URL.
8. Redeploy the backend after changing the CORS value.

## 6. Production Configuration Checklist

Before a public deployment, verify:

- `APP_ENV=production`
- PostgreSQL is used, not SQLite.
- `AUTO_CREATE_TABLES=false`
- `SECRET_KEY` is long, random, and not committed to Git.
- `BACKEND_CORS_ORIGINS` contains only the real frontend domain.
- `TRUSTED_HOSTS` contains only the real backend host.
- `NEXT_PUBLIC_API_URL` points to the real backend URL.
- `/health` returns database status `ok`.
- `alembic upgrade head` succeeds.
- Registration, login, upload, analysis, explicit save, and history retrieval are tested after deployment.
- Guest scan requests can send the `X-Guest-Session-ID` header through CORS.

## 7. History Policy Verification

The hosted application must keep the Option B policy:

1. Perform a scan while logged in. Confirm it does not appear in history before clicking **Simpan ke Riwayat**.
2. Click **Simpan ke Riwayat**. Confirm it appears in the current account's history.
3. Perform a guest scan, click **Login untuk simpan riwayat**, and log in with an existing account. Confirm only the selected scan is saved.
4. Perform a guest scan, create a new account, and confirm the previous guest scan is not inherited.
5. Confirm account B cannot view or save account A's scan.

## 8. Troubleshooting

### `TypeError: Failed to fetch`

This means the browser could not reach the backend. Check:

- Is the backend service running?
- Is `NEXT_PUBLIC_API_URL` correct?
- Is the backend URL using `https://` in production?
- Does `BACKEND_CORS_ORIGINS` include the frontend URL exactly?
- Did you redeploy after changing environment variables?

### CORS blocks `X-Guest-Session-ID`

The backend must allow the custom header. The included FastAPI configuration already includes:

```text
X-Guest-Session-ID
```

in its allowed CORS headers.

### `Production must use PostgreSQL, not SQLite`

The backend is running with `APP_ENV=production` but `DATABASE_URL` still points to SQLite. Replace it with the managed PostgreSQL connection string.
