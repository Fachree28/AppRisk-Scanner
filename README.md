# AppRisk Scanner

AppRisk Scanner is a Next.js and FastAPI web application for early risk detection of downloaded files. It performs static analysis only, never executes uploaded files, and does not claim that a file is certainly safe or certainly malware.

## Architecture

```text
Browser
  -> Next.js frontend
  -> FastAPI backend API
  -> PostgreSQL database
```

- Frontend: `frontend/`
- Backend: `backend/`
- Database ORM: SQLAlchemy
- Database migrations: Alembic
- Production database: PostgreSQL
- Backend container: `backend/Dockerfile`
- Render infrastructure example: `render.yaml`

## Main Features

- Guest file scanning without login
- Optional account registration and login
- Explicit-save scan history for authenticated users
- Guest scan ownership protection with `X-Guest-Session-ID`
- Static checks for risky extensions, double extensions, ZIP contents, suspicious strings, and source indicators
- Raw uploaded files deleted after analysis
- Metadata and findings stored in PostgreSQL

## History Policy

AppRisk Scanner uses **Option B**: only scans that the user explicitly chooses to save appear in history.

- Logged-in scans are not saved automatically.
- A guest can click **Login untuk simpan riwayat** and save the selected scan after logging in with an existing account.
- A newly created account does not inherit scans made before registration.

Read [`HISTORY_POLICY.md`](HISTORY_POLICY.md) for the complete rules.

## Quick Start With PostgreSQL

Start PostgreSQL with Docker:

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

Then run:

```bash
cd frontend
pnpm install
pnpm dev
```

## Deployment

Read [`DEPLOYMENT.md`](DEPLOYMENT.md) for step-by-step PostgreSQL, Alembic, Docker, Render, and Vercel deployment instructions.

Read [`PRODUCTION_CHECKLIST.md`](PRODUCTION_CHECKLIST.md) before making the application public.

## Useful Commands

```bash
# Apply database migrations
cd backend
alembic upgrade head

# Create a new migration after changing SQLAlchemy models
alembic revision --autogenerate -m "describe change"

# Backend tests
pytest tests/ -q

# Frontend build
cd frontend
pnpm build
```

## API

- `POST /api/v1/auth/register`
- `POST /api/v1/auth/login`
- `GET /api/v1/auth/me`
- `POST /api/v1/scans/upload`
- `GET /api/v1/scans/{scan_id}`
- `POST /api/v1/scans/{scan_id}/analyze`
- `GET /api/v1/scans/{scan_id}/details`
- `GET /api/v1/history/saved`
- `POST /api/v1/history/{scan_id}/save`
- `GET /api/v1/history/{saved_scan_id}`
- `DELETE /api/v1/history/{saved_scan_id}`

Guest scan requests use the `X-Guest-Session-ID` header. The frontend handles this automatically.

## Limitations

- RAR inspection is limited.
- Full PE metadata and digital signature trust-chain verification are not implemented.
- APK permission parsing is limited.
- JWT tokens are currently stored in browser storage; a more hardened production version should use secure cookie-based sessions or refresh-token rotation.
