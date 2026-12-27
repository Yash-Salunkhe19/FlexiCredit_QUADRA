"""Each pytest process gets its own temporary PostgreSQL database, so suites can run in parallel."""

import os
import uuid

import psycopg
import pytest
from dotenv import dotenv_values
from sqlalchemy.engine import make_url

_ADMIN = os.environ.get("TEST_DATABASE_URL") or dotenv_values(".env").get("TEST_DATABASE_URL")
if not _ADMIN:
    pytest.exit("Set TEST_DATABASE_URL (environment or .env) to a PostgreSQL server; see README.", returncode=2)
_NAME = f"flexicredit_test_{uuid.uuid4().hex[:12]}"
os.environ["DATABASE_URL"] = make_url(_ADMIN).set(database=_NAME).render_as_string(hide_password=False)
os.environ["APP_ENV"] = "test"


def _admin_sql(statement: str) -> None:
    dsn = make_url(_ADMIN).set(drivername="postgresql").render_as_string(hide_password=False)
    with psycopg.connect(dsn, autocommit=True, connect_timeout=5) as conn:
        conn.execute(statement)


@pytest.fixture(scope="session")
def database():
    from alembic import command
    from alembic.config import Config

    from app.db.session import get_engine

    _admin_sql(f'CREATE DATABASE "{_NAME}"')
    try:
        command.upgrade(Config("alembic.ini"), "head")
        yield get_engine()
    finally:
        get_engine().dispose()
        _admin_sql(f'DROP DATABASE IF EXISTS "{_NAME}" WITH (FORCE)')


@pytest.fixture
def client(database):
    from fastapi.testclient import TestClient

    from app.main import create_app

    with TestClient(create_app(), raise_server_exceptions=False) as c:
        yield c


LENDER = {"X-Demo-Role": "lender"}


def as_worker(worker_id: str) -> dict[str, str]:
    return {"X-Demo-Role": "worker", "X-Demo-Worker-Id": worker_id}


@pytest.fixture(scope="session")
def seeded(database):
    from sqlalchemy.orm import Session

    from app.services.seed import seed

    with Session(database) as s:
        seed(s)
    return database


@pytest.fixture
def db(seeded):
    from sqlalchemy.orm import Session

    with Session(seeded) as s:
        yield s


@pytest.fixture
def api(client, seeded):
    client.headers.update(LENDER)
    return client


@pytest.fixture
def new_worker(api):
    """Create a fresh, empty worker through the API and return its id."""

    def make(**overrides) -> str:
        wid = f"t-{uuid.uuid4().hex[:10]}"
        body = {
            "id": wid,
            "name": "Test worker",
            "category": "delivery_partner",
            "liquidity_buffer": "2500",
            "own_accounts": ["OWN-1"],
            "proposed_emi": "3800",
            "income_sources": [
                {"id": f"{wid}-app", "name": "App", "kind": "gig_platform", "expected_payout_days": 7},
                {"id": f"{wid}-cash", "name": "Cash", "kind": "cash"},
            ],
        } | overrides
        r = api.post("/api/v1/workers", json=body)
        assert r.status_code == 201, r.text
        return wid

    return make
