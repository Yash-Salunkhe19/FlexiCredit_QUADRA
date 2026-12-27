from collections.abc import Iterator
from functools import lru_cache

from sqlalchemy import Engine, create_engine
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import get_settings


@lru_cache
def get_engine() -> Engine:
    s = get_settings()
    return create_engine(
        s.database_url,
        pool_pre_ping=True,
        connect_args={"connect_timeout": s.db_connect_timeout_seconds},
    )


def get_db() -> Iterator[Session]:
    """One session per request; anything not committed is rolled back on close."""
    with sessionmaker(get_engine(), expire_on_commit=False)() as session:
        yield session
