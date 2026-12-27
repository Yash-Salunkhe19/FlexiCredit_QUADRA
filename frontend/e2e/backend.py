"""Starts a backend for browser tests on its own throwaway database, so tests never touch the demo data.

Needs TEST_DATABASE_URL (environment or backend/.env), the same setting the backend's own tests use.
The database is recreated and seeded on every start, and removed after the run ("--drop"). Any other database is left alone.
"""

import os
import pathlib
import sys

import psycopg
from dotenv import dotenv_values
from sqlalchemy.engine import make_url

NAME = "flexicredit_e2e"
BACKEND = pathlib.Path(__file__).resolve().parents[2] / "backend"

if __name__ == "__main__":
    os.chdir(BACKEND)
    sys.path.insert(0, str(BACKEND))
    admin = os.environ.get("TEST_DATABASE_URL") or dotenv_values(".env").get("TEST_DATABASE_URL")
    if not admin:
        sys.exit("Set TEST_DATABASE_URL to a PostgreSQL server; see the README.")
    url = make_url(admin)
    with psycopg.connect(url.set(drivername="postgresql").render_as_string(hide_password=False), autocommit=True) as conn:
        conn.execute(f'DROP DATABASE IF EXISTS "{NAME}" WITH (FORCE)')
        if sys.argv[1] == "--drop":
            sys.exit()
        conn.execute(f'CREATE DATABASE "{NAME}"')
    os.environ |= {
        "DATABASE_URL": url.set(database=NAME).render_as_string(hide_password=False),
        "APP_ENV": os.environ.get("E2E_APP_ENV", "test"),
        "LOG_LEVEL": "WARNING",
        "DB_CONNECT_TIMEOUT_SECONDS": "15",  # three browsers at once can briefly starve a small computer
        "CORS_ORIGINS": sys.argv[2],
    }

    from functools import partial

    import uvicorn
    from alembic import command
    from alembic.config import Config
    from sqlalchemy.orm import Session

    command.upgrade(Config("alembic.ini"), "head")
    from app.db import session as db
    from app.db.session import get_engine
    from app.models import Worker
    from app.services.assessments import create_assessment
    from app.services.seed import seed

    # Keep enough connections open for three browsers. Extra ones would each start a new PostgreSQL process.
    db.create_engine = partial(db.create_engine, pool_size=20, max_overflow=0)
    with Session(get_engine()) as session:
        for worker_id in seed(session):  # one saved assessment each, as in the demo data
            worker = session.get_one(Worker, worker_id)
            create_assessment(session, worker, worker.proposed_emi)
        session.commit()
    get_engine().dispose()
    uvicorn.run("app.main:create_app", factory=True, port=int(sys.argv[1]), log_level="warning")
