import uuid

from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def register_account(label: str):
    unique = uuid.uuid4().hex[:10]
    response = client.post(
        "/api/v1/auth/register",
        json={
            "email": f"{label}-{unique}@example.com",
            "password": "Aman12345",
            "full_name": f"User {label}",
        },
    )
    assert response.status_code == 201
    return response.json()["access_token"]


def upload_and_analyze_guest(guest_session_id: str):
    headers = {"X-Guest-Session-ID": guest_session_id}
    upload = client.post(
        "/api/v1/scans/upload",
        headers=headers,
        files={"file": ("sample.bat", b"echo hello", "text/plain")},
        data={"source_type": "unknown"},
    )
    assert upload.status_code == 200
    scan_id = upload.json()["id"]
    analyze = client.post(f"/api/v1/scans/{scan_id}/analyze", headers=headers)
    assert analyze.status_code == 200
    return scan_id


def test_completed_scan_is_not_in_history_until_explicitly_saved():
    token = register_account("option-b")
    headers = {"Authorization": f"Bearer {token}"}

    upload = client.post(
        "/api/v1/scans/upload",
        headers=headers,
        files={"file": ("owned.bat", b"echo hello", "text/plain")},
        data={"source_type": "official_website"},
    )
    assert upload.status_code == 200
    scan_id = upload.json()["id"]
    assert client.post(f"/api/v1/scans/{scan_id}/analyze", headers=headers).status_code == 200

    history_before = client.get("/api/v1/history/saved", headers=headers)
    assert history_before.status_code == 200
    assert all(item["scan_id"] != scan_id for item in history_before.json())

    save = client.post(
        f"/api/v1/history/{scan_id}/save",
        headers=headers,
        json={"name": "Owned scan", "notes": ""},
    )
    assert save.status_code == 200

    history_after = client.get("/api/v1/history/saved", headers=headers)
    assert any(item["scan_id"] == scan_id for item in history_after.json())


def test_guest_scan_can_be_saved_after_login_from_same_guest_session():
    guest_session_id = "guestsessionexistingaccount123456"
    scan_id = upload_and_analyze_guest(guest_session_id)
    token = register_account("existing")

    save = client.post(
        f"/api/v1/history/{scan_id}/save",
        headers={
            "Authorization": f"Bearer {token}",
            "X-Guest-Session-ID": guest_session_id,
        },
        json={"name": "Guest scan selected", "notes": ""},
    )
    assert save.status_code == 200


def test_guest_scan_cannot_be_saved_from_different_guest_session():
    scan_id = upload_and_analyze_guest("guestsessionoriginal123456789")
    token = register_account("different")

    save = client.post(
        f"/api/v1/history/{scan_id}/save",
        headers={
            "Authorization": f"Bearer {token}",
            "X-Guest-Session-ID": "guestsessiondifferent12345678",
        },
        json={"name": "Should fail", "notes": ""},
    )
    assert save.status_code == 403
