from fastapi.testclient import TestClient

from app.api.routes import health as health_route
from app.main import app

client = TestClient(app)


def test_health_check_returns_ok() -> None:
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok", "service": "uniflow-api"}


def test_database_health_check_connected(monkeypatch) -> None:
    monkeypatch.setattr(health_route, "check_database_connection", lambda: True)

    response = client.get("/health/db")
    assert response.status_code == 200
    assert response.json() == {"status": "ok", "database": "connected"}


def test_database_health_check_failure_returns_503(monkeypatch) -> None:
    def _fail() -> bool:
        raise RuntimeError("DB unreachable")

    monkeypatch.setattr(health_route, "check_database_connection", _fail)

    response = client.get("/health/db")
    assert response.status_code == 503
    assert response.json() == {"detail": "Database connection failed"}
