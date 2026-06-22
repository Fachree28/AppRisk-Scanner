# Change Log — Hosting-Ready Revision

## Frontend

- Added show/hide control for the confirmation password field.
- Added field-level validation messages for name, email, password, and confirmation password.
- Replaced raw `TypeError: Failed to fetch` with a clear server-connection message.
- Preserved backend error reasons such as duplicate email or invalid credentials.
- Set the register button icon to its native 14×14 pixel size to reduce blur.
- Removed remote Google Font fetching from the root layout so production builds do not depend on Google Fonts availability.

## Backend

- Added PostgreSQL driver support with `psycopg`.
- Added Alembic database migrations and initial schema migration.
- Added production configuration validation.
- Added database-aware health check.
- Added Dockerfile, `.dockerignore`, Render Blueprint, and Docker Compose PostgreSQL setup.
- Improved authentication error messages.
- Added `email-validator`, which is required by Pydantic `EmailStr`.

## Documentation

- Added `DEPLOYMENT.md`.
- Added `PRODUCTION_CHECKLIST.md`.
- Updated `README.md`, `DEVELOPER.md`, and `REPORT_ALIGNMENT.md`.

## 2026-06-04 — Option B Explicit-Save History

- Added explicit-save history policy: completed scans are not automatically added to history.
- Added browser-scoped guest scan ownership using `X-Guest-Session-ID` and `scans.guest_session_id`.
- Added Alembic migration `0002_add_guest_session_id.py`.
- Added automatic save after an existing user logs in from the result-page save action.
- New account registration rotates the guest session so pre-registration scans are not inherited.
- Added backend authorization checks so users cannot view or save other users' scans.
- Added `HISTORY_POLICY.md` and updated deployment / production documentation.
- Added backend tests for Option B history behavior.
