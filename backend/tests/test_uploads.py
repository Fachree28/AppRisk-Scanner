from fastapi.testclient import TestClient
import tempfile

from app.main import app

client = TestClient(app)
GUEST_HEADERS = {"X-Guest-Session-ID": "guesttestsession1234567890"}


def test_health_check():
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok", "database": "ok"}


def test_upload_file():
    with tempfile.NamedTemporaryFile(suffix=".exe") as file_handle:
        file_handle.write(b"fake exe content")
        file_handle.seek(0)
        response = client.post(
            "/api/v1/scans/upload",
            headers=GUEST_HEADERS,
            files={"file": ("test.exe", file_handle, "application/octet-stream")},
        )
        assert response.status_code == 200
        data = response.json()
        assert "id" in data
        assert data["filename"] == "test.exe"
        assert data["status"] == "pending"


def test_guest_upload_requires_guest_session():
    with tempfile.NamedTemporaryFile(suffix=".exe") as file_handle:
        file_handle.write(b"fake exe content")
        file_handle.seek(0)
        response = client.post(
            "/api/v1/scans/upload",
            files={"file": ("test.exe", file_handle, "application/octet-stream")},
        )
        assert response.status_code == 400
        assert "Guest session" in response.json()["detail"]


def test_unsupported_extension():
    with tempfile.NamedTemporaryFile(suffix=".txt") as file_handle:
        file_handle.write(b"test content")
        file_handle.seek(0)
        response = client.post(
            "/api/v1/scans/upload",
            headers=GUEST_HEADERS,
            files={"file": ("test.txt", file_handle, "text/plain")},
        )
        assert response.status_code == 400
