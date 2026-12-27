import json
import logging

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.errors import ConflictError
from app.core.logging import JsonFormatter
from app.db.session import get_db
from app.main import create_app


def test_health(client):
    r = client.get("/api/v1/health")
    assert r.status_code == 200
    body = r.json()
    assert body["success"] is True and body["error"] is None
    assert body["data"]["status"] == "ok"
    assert r.headers["X-Request-ID"]


def test_database_health(client):
    r = client.get("/api/v1/health/database")
    assert r.status_code == 200
    assert r.json()["data"]["database"] == "connected"


def test_database_unavailable_returns_503_without_leaking_details():
    # A real connection attempt to a closed port, not a mock.
    dead = create_engine("postgresql+psycopg://secretuser@127.0.0.1:1/x", connect_args={"connect_timeout": 2})

    def broken_db():
        with Session(dead) as s:
            yield s

    app = create_app()
    app.dependency_overrides[get_db] = broken_db
    with TestClient(app, raise_server_exceptions=False) as c:
        r = c.get("/api/v1/health/database")
        assert c.get("/api/v1/health").status_code == 200  # liveness does not depend on the database
    assert r.status_code == 503
    assert r.json()["error"]["code"] == "database_unavailable"
    assert "secretuser" not in r.text


def test_invalid_configuration(monkeypatch):
    with pytest.raises(ValidationError, match="postgresql"):
        Settings(_env_file=None, database_url="sqlite:///x.db")
    with pytest.raises(ValidationError):
        Settings(_env_file=None, database_url="postgresql+psycopg://x/y", log_level="LOUD")
    monkeypatch.delenv("DATABASE_URL")
    with pytest.raises(ValidationError, match="database_url"):
        Settings(_env_file=None)


def test_errors_share_one_envelope():
    app = create_app()

    @app.get("/boom")
    def boom():
        raise RuntimeError("internal secret")

    @app.get("/conflict")
    def conflict():
        raise ConflictError("Already there")

    @app.get("/typed")
    def typed(n: int):
        return n

    with TestClient(app, raise_server_exceptions=False) as c:
        cases = {
            "/boom": (500, "internal_error"),
            "/conflict": (409, "conflict"),
            "/typed?n=abc": (422, "validation_error"),
            "/nope": (404, "not_found"),
        }
        for url, (status, code) in cases.items():
            r = c.get(url)
            assert r.status_code == status
            assert r.json()["success"] is False and r.json()["data"] is None
            assert r.json()["error"]["code"] == code
            assert "internal secret" not in r.text


def test_openapi_and_swagger(client):
    assert "/api/v1/health" in client.get("/api/v1/openapi.json").json()["paths"]
    assert client.get("/docs").status_code == 200


def test_json_logging():
    record = logging.LogRecord("x", logging.INFO, "", 0, "hello", None, None)
    record.status_code = 200
    entry = json.loads(JsonFormatter().format(record))
    assert entry["message"] == "hello" and entry["status_code"] == 200
