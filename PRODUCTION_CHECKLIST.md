# Production Checklist

## Backend

- [ ] Use PostgreSQL connection string in `DATABASE_URL`.
- [ ] Set `APP_ENV=production`.
- [ ] Set `AUTO_CREATE_TABLES=false`.
- [ ] Set a random `SECRET_KEY` of at least 32 characters.
- [ ] Restrict `BACKEND_CORS_ORIGINS` to the frontend production URL.
- [ ] Restrict `TRUSTED_HOSTS` to the backend production host.
- [ ] Confirm CORS allows `X-Guest-Session-ID`.
- [ ] Run `alembic upgrade head`.
- [ ] Verify `/health` returns `{"status":"ok","database":"ok"}`.
- [ ] Verify `/docs` loads only if public API docs are acceptable.

## Frontend

- [ ] Set `NEXT_PUBLIC_API_URL` to the backend production URL.
- [ ] Redeploy after changing environment variables.
- [ ] Verify register and login errors are understandable.
- [ ] Verify register, login, logout, upload, analysis, explicit save, and history retrieval.

## History Policy — Option B

- [ ] A completed scan does not appear in history automatically.
- [ ] A scan appears only after the user clicks **Simpan ke Riwayat**.
- [ ] A guest scan can be saved after login with an existing account from the same guest session.
- [ ] A newly created account does not inherit pre-registration guest scans.
- [ ] One user cannot view or save another user's scan.

## Data and Security

- [ ] Confirm uploaded raw files are deleted after analysis.
- [ ] Confirm only metadata, findings, and explicitly saved history are stored.
- [ ] Confirm password hashes, not plain passwords, are stored.
- [ ] Back up the PostgreSQL database before destructive migrations.
