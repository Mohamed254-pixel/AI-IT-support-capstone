"""Lazy database setup so API liveness does not require a running PostgreSQL server."""

from collections.abc import Generator
from functools import lru_cache

from sqlalchemy import Engine, create_engine
from sqlalchemy.orm import Session

from backend.core.config import get_settings


@lru_cache
def get_engine() -> Engine:
    return create_engine(
        str(get_settings().database_url), pool_pre_ping=True, connect_args={"connect_timeout": 5}
    )


def get_db() -> Generator[Session, None, None]:
    """Provide a request-scoped session; callers explicitly commit writes."""
    with Session(get_engine()) as session:
        yield session
