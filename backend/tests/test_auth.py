import uuid

from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_registered_account_can_login_again():
    unique = uuid.uuid4().hex[:10]
    email = f"user-{unique}@example.com"
    password = "Aman12345"
    full_name = "Pengguna Uji"

    register_response = client.post(
        "/api/v1/auth/register",
        json={"email": email, "password": password, "full_name": full_name},
    )
    assert register_response.status_code == 201
    assert register_response.json()["user"]["full_name"] == full_name

    login_response = client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": password},
    )
    assert login_response.status_code == 200
    assert login_response.json()["user"]["email"] == email


def test_login_rejects_unknown_account():
    response = client.post(
        "/api/v1/auth/login",
        json={"email": "unknown-account@example.com", "password": "Aman12345"},
    )
    assert response.status_code == 401


def test_registration_rejects_weak_password():
    unique = uuid.uuid4().hex[:10]
    response = client.post(
        "/api/v1/auth/register",
        json={"email": f"weak-{unique}@example.com", "password": "password", "full_name": "Pengguna Lemah"},
    )
    assert response.status_code == 422


def test_duplicate_registration_returns_reason():
    unique = uuid.uuid4().hex[:10]
    email = f"duplicate-{unique}@example.com"
    payload = {"email": email, "password": "Aman12345", "full_name": "Pengguna Duplikat"}

    first = client.post("/api/v1/auth/register", json=payload)
    second = client.post("/api/v1/auth/register", json=payload)

    assert first.status_code == 201
    assert second.status_code == 409
    assert "sudah terdaftar" in second.json()["detail"]
