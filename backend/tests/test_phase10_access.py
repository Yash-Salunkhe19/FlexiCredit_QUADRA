"""The shared demo passcode that protects a hosted demonstration, tested on the real application and database."""

import logging
import re

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.core.config import Settings, get_settings
from app.main import create_app
from tests.conftest import LENDER, as_worker

PASSCODE = "test-only-passcode-0001"
SITE = "https://flexicredit-example.vercel.app"
GOOD = {"Authorization": f"Bearer {PASSCODE}"}
DB = "postgresql+psycopg://x/y"


@pytest.fixture
def hosted(seeded, monkeypatch):
    """The application exactly as it is configured in production, on the test database."""
    monkeypatch.setenv("APP_ENV", "production")
    monkeypatch.setenv("DEMO_ACCESS_TOKEN", PASSCODE)
    monkeypatch.setenv("CORS_ORIGINS", SITE)
    get_settings.cache_clear()
    try:
        with TestClient(create_app(), raise_server_exceptions=False) as c:
            yield c
    finally:
        monkeypatch.undo()
        get_settings.cache_clear()


def refused(r) -> bool:
    return r.status_code == 401 and r.json()["error"]["code"] == "access_denied" and r.json()["data"] is None


def test_every_endpoint_refuses_a_request_without_the_passcode(hosted):
    found = {(method.upper(), path) for path, methods in hosted.app.openapi()["paths"].items() for method in methods}
    assert len(found) >= 32
    for method, path in found:
        r = hosted.request(method, re.sub(r"{\w+}", "ravi", path), headers=LENDER)
        assert r.status_code == 200 if path == "/api/v1/health" else refused(r), (method, path)


@pytest.mark.parametrize(
    "value",
    ["", "Bearer", "Bearer ", "Bearer wrong", f"Bearer {PASSCODE}x", f"Bearer {PASSCODE[:-1]}", f"Bearer {PASSCODE.upper()}",
     f"Basic {PASSCODE}", PASSCODE, "Bearer passcodé".encode("latin-1"), "Bearer null", "Bearer undefined"],
)  # fmt: skip
def test_a_wrong_passcode_is_refused(hosted, value):
    r = hosted.get("/api/v1/workers", headers={**LENDER, "Authorization": value})
    assert refused(r)
    assert r.headers["WWW-Authenticate"] == "Bearer"
    assert PASSCODE not in r.text


def test_the_passcode_is_only_accepted_in_the_header(hosted):
    assert refused(hosted.get(f"/api/v1/workers?token={PASSCODE}&access_token={PASSCODE}", headers=LENDER))
    assert refused(hosted.get("/api/v1/workers", headers=LENDER, cookies={"Authorization": f"Bearer {PASSCODE}"}))


def test_the_right_passcode_opens_the_application(hosted):
    assert hosted.get("/api/v1/health/database", headers=GOOD).json()["data"]["database"] == "connected"
    assert hosted.get("/api/v1/workers", headers={**GOOD, **LENDER}).json()["data"]["total"] >= 7
    own = hosted.get("/api/v1/affordability/ravi", headers={**GOOD, **as_worker("ravi")}).json()["data"]
    assert (own["maximum_affordable_emi"], own["repayment_headroom"]) == ("4500.00", "700.00")


def test_the_passcode_does_not_replace_the_role_rules(hosted):
    assert hosted.get("/api/v1/workers", headers=GOOD).json()["error"]["code"] == "unauthorized"
    assert hosted.get("/api/v1/workers", headers={**GOOD, **as_worker("ravi")}).status_code == 403
    assert hosted.get("/api/v1/workers/meena", headers={**GOOD, **as_worker("ravi")}).status_code == 403


def test_a_refused_request_is_not_read_and_changes_nothing(hosted):
    broken = hosted.post("/api/v1/assessments", content=b"{not json", headers=LENDER)
    assert refused(broken)  # 422 would mean the body had been read
    count = lambda: hosted.get("/api/v1/assessments?worker_id=ravi", headers={**GOOD, **LENDER}).json()["data"]["items"]  # noqa: E731
    before = count()
    assert refused(hosted.post("/api/v1/assessments", json={"worker_id": "ravi"}, headers=LENDER))
    assert count() == before


def test_the_browser_may_ask_permission_and_read_a_refusal(hosted):
    ask = {"Origin": SITE, "Access-Control-Request-Method": "GET", "Access-Control-Request-Headers": "authorization,x-demo-role"}
    r = hosted.options("/api/v1/workers", headers=ask)
    assert r.status_code == 200 and r.headers["Access-Control-Allow-Origin"] == SITE
    assert "authorization" in r.headers["Access-Control-Allow-Headers"].lower()
    r = hosted.get("/api/v1/workers", headers={"Origin": SITE})
    assert refused(r) and r.headers["Access-Control-Allow-Origin"] == SITE


@pytest.mark.parametrize(
    "origin", ["https://evil.example", SITE + ".evil.example", "http://flexicredit-example.vercel.app", "null"]
)
def test_other_websites_get_no_permission(hosted, origin):
    r = hosted.options("/api/v1/workers", headers={"Origin": origin, "Access-Control-Request-Method": "GET"})
    assert r.status_code == 400 and "Access-Control-Allow-Origin" not in r.headers
    assert (
        "Access-Control-Allow-Origin" not in hosted.get("/api/v1/workers", headers={**GOOD, **LENDER, "Origin": origin}).headers
    )


def test_public_health_says_nothing_sensitive(hosted):
    body = hosted.get("/api/v1/health").json()["data"]
    assert body == {"status": "ok", "service": "FlexiCredit API", "environment": "production"}


@pytest.mark.parametrize("path", ["/docs", "/redoc", "/docs/oauth2-redirect", "/openapi.json", "/api/v1/openapi.json"])
def test_api_documentation_is_off_even_with_the_passcode(hosted, path):
    assert refused(hosted.get(path))
    assert hosted.get(path, headers=GOOD).status_code == 404


def test_the_passcode_is_never_logged(hosted, caplog):
    logger = logging.getLogger("flexicredit")
    logger.addHandler(caplog.handler)
    try:
        hosted.get("/api/v1/workers", headers={**GOOD, **LENDER})
        hosted.get("/api/v1/workers", headers={"Authorization": "Bearer a-wrong-passcode-999"})
    finally:
        logger.removeHandler(caplog.handler)
    written = " ".join(str(vars(r)) for r in caplog.records)
    assert "/api/v1/workers" in written
    assert PASSCODE not in written and "a-wrong-passcode-999" not in written
    assert PASSCODE not in repr(Settings(_env_file=None, database_url=DB, demo_access_token=PASSCODE))


def test_production_does_not_start_unprotected():
    ok = {"_env_file": None, "database_url": DB, "app_env": "production", "cors_origins": SITE, "demo_access_token": PASSCODE}
    assert Settings(**ok).cors_origin_list == [SITE]
    for change, message in [
        ({"demo_access_token": None}, "DEMO_ACCESS_TOKEN is required"),
        ({"demo_access_token": ""}, "DEMO_ACCESS_TOKEN is required"),
        ({"demo_access_token": "short"}, "at least 16"),
        ({"demo_access_token": "has spaces in the middle"}, "without spaces"),
        ({"cors_origins": "*"}, "CORS_ORIGINS"),
        ({"cors_origins": ""}, "CORS_ORIGINS"),
        ({"cors_origins": "https://*.vercel.app"}, "CORS_ORIGINS"),
        ({"cors_origins": SITE + "/"}, "CORS_ORIGINS"),
        ({"cors_origins": "http://localhost:5173"}, "CORS_ORIGINS"),
    ]:
        with pytest.raises(ValidationError, match=message):
            Settings(**{**ok, **change})


def test_a_rejected_setting_is_not_printed():
    for bad in ({"demo_access_token": "my secret passcode"}, {"database_url": "mysql://user:hunter2-secret@host/db"}):
        with pytest.raises(ValidationError) as e:
            Settings(**{"_env_file": None, "database_url": DB, **bad})
        assert "my secret passcode" not in str(e.value) and "hunter2-secret" not in str(e.value)


def test_development_needs_no_passcode(api):
    assert api.get("/api/v1/workers").status_code == 200
    assert api.get("/docs").status_code == 200
