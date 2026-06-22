# Scan History Policy — Option B

AppRisk Scanner uses an explicit-save history policy. A completed scan is **not** added to history automatically.

## Rules

1. A logged-in user may scan files without saving them.
2. A scan appears in history only after the user clicks **Simpan ke Riwayat**.
3. A guest may scan and view the current result without an account.
4. If a guest clicks **Login untuk simpan riwayat** and logs in with an existing account, only that selected scan is saved to the account.
5. If a guest chooses **Lanjut tanpa Login**, the modal closes and the scan is not saved.
6. If a guest creates a new account, scans made before registration are not inherited by the new account. The user must scan again and then choose to save the new result.
7. History endpoints always filter by the authenticated user's ID. One account cannot view another account's saved scans.

## Guest Session Protection

Guest scans are associated with a browser-scoped `X-Guest-Session-ID` header. This prevents a scan ID alone from being sufficient to view or save a guest result.

- The frontend creates the guest session ID and stores it in `localStorage`.
- The backend stores it in `scans.guest_session_id` for guest scans.
- When a guest logs in and explicitly saves a scan, the backend checks that the guest session matches, assigns the scan to the authenticated user, and clears the guest session value.
- Registration rotates the browser guest session so a newly created account does not inherit pre-registration scans.

## Database Relationships

```text
users
  1 ─── * saved_scans * ─── 1 scans
                              1
                              │
                              *
                         scan_findings
```

The `scans` table stores scan metadata and results. The `saved_scans` table is the explicit record that makes a scan visible in a user's history.
