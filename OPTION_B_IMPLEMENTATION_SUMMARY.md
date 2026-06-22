# Option B Implementation Summary

The project now uses explicit-save history behavior.

## Verified backend behavior

- A completed logged-in scan does not appear in history until explicitly saved.
- A guest scan can be saved after login with an existing account from the same guest browser session.
- A different guest browser session cannot save the scan.
- Backend tests: 19 passed.
- Alembic migration head: `0002_add_guest_session_id`.

## Frontend behavior

- Result page shows **Simpan ke Riwayat** for logged-in users.
- Result page shows **Login untuk simpan riwayat** for guests.
- Login opened from the save action saves only the selected scan after successful login.
- Creating a new account does not inherit pre-registration guest scans.

## Local verification commands

```bash
cd backend
pip install -r requirements.txt
alembic upgrade head
pytest tests/ -q

cd ../frontend
pnpm install
pnpm build
```
