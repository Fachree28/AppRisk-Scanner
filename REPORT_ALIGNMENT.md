# AppRisk Scanner — Alignment with the Project Report

This implementation follows the system concept described in the AppRisk Scanner project report:

- The application is an early risk detection tool, not an antivirus verdict engine.
- File analysis is static only. Uploaded files are never executed.
- Users can perform a Guest Scan without an account.
- Login is optional and is required only to save and view scan history.
- Raw uploaded files are temporary. After analysis, the raw file is deleted; only metadata, findings, score, and selected history records remain.

## Authentication and Account Persistence

The backend uses FastAPI, SQLAlchemy, bcrypt password hashing, JWT access tokens, and PostgreSQL for hosted production.

- `POST /api/v1/auth/register` creates a persistent account in the configured database.
- Email addresses are unique and normalized to lowercase.
- The account name is stored in `users.full_name` and is shown in the navbar after login.
- `POST /api/v1/auth/login` only accepts credentials from previously registered accounts.
- Multiple different accounts can be created and used again later because accounts are stored in PostgreSQL, not only in the browser.
- Alembic migrations manage the database schema across deployments.

## Optional Login and History — Option B

History uses an explicit-save policy:

- A scan is not added to history automatically, even when the user is logged in.
- A user must click **Simpan ke Riwayat** for the scan to appear in history.
- A guest may log in with an existing account from the save action; only the selected scan is saved.
- A newly created account does not inherit scans made before registration.
- Guest scans are protected with a browser-scoped guest session ID.

## Static Analysis Flow

The analysis service is implemented in:

- `backend/app/services/analyzer.py`
- `backend/app/api/routes/scans.py`

The current MVP checks:

1. Supported extension validation.
2. SHA-256 hash and file metadata extraction.
3. Double-extension detection, such as `document.pdf.exe`.
4. Risky extension detection for executable, installer, APK, DLL, and script files.
5. ZIP archive inspection for executable, script, DLL, encrypted entries, and suspicious filenames.
6. Suspicious string detection, including PowerShell, command execution, download utilities, registry operations, and URL references.
7. File-source scoring based on the source selected by the user.
8. Honest limitation findings for RAR parsing, APK permission parsing, and cross-platform digital signature verification.

## Risk Score Thresholds

- `0–29`: SAFE
- `30–69`: WARNING
- `70–100`: DANGER

The score is an indication based on the findings that could be inspected. It must not be interpreted as certainty that a file is safe or malware.
