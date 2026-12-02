"""Real PostgreSQL fixtures; no SQLite substitution or pretend integration passes."""

import os
import uuid
from contextlib import contextmanager

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.orm import Session

from backend.api.dependencies import get_knowledge_retriever
from backend.data_engineering.generate import write_dataset
from backend.data_engineering.pipeline import run_pipeline
from backend.db.session import get_db
from backend.main import app
from backend.rag.retriever import KnowledgeRetriever


@contextmanager
def isolated_postgres():
    url = os.getenv("TEST_DATABASE_URL")
    if not url:
        pytest.skip("Set TEST_DATABASE_URL for real PostgreSQL integration tests")
    if not url.startswith("postgresql+psycopg://"):
        pytest.fail("TEST_DATABASE_URL must use PostgreSQL and psycopg")
    schema = "resolve_test_" + uuid.uuid4().hex
    admin = create_engine(url)
    with admin.begin() as connection:
        connection.execute(text(f'CREATE SCHEMA "{schema}"'))
    engine = create_engine(url, connect_args={"options": f"-csearch_path={schema},public"})
    try:
        yield engine
    finally:
        engine.dispose()
        with admin.begin() as connection:
            connection.execute(text(f'DROP SCHEMA "{schema}" CASCADE'))
        admin.dispose()


def migrate(engine, revision="head", downgrade=False):
    config = Config("alembic.ini")
    with engine.begin() as connection:
        config.attributes["connection"] = connection
        config.attributes["version_table_schema"] = connection.scalar(
            text("SELECT current_schema()")
        )
        assert config.attributes["version_table_schema"].startswith("resolve_test_")
        (command.downgrade if downgrade else command.upgrade)(config, revision)


@pytest.fixture
def pg_engine():
    with isolated_postgres() as engine:
        yield engine


@pytest.fixture
def migrated_engine(pg_engine):
    migrate(pg_engine)
    return pg_engine


@pytest.fixture(scope="session")
def seeded_engine(tmp_path_factory):
    with isolated_postgres() as engine:
        migrate(engine)
        directory = tmp_path_factory.mktemp("synthetic-seed")
        write_dataset(directory / "raw")
        run_pipeline(engine, KnowledgeRetriever(engine), directory / "raw", directory / "processed")
        yield engine


@pytest.fixture
def client(seeded_engine):
    # Request-level commits release savepoints; the outer test transaction always rolls back.
    connection = seeded_engine.connect()
    transaction = connection.begin()

    def override_db():
        with Session(connection, join_transaction_mode="create_savepoint") as session:
            yield session

    app.dependency_overrides[get_db] = override_db
    app.dependency_overrides[get_knowledge_retriever] = lambda: KnowledgeRetriever(seeded_engine)
    try:
        with TestClient(app) as test_client:
            yield test_client
    finally:
        app.dependency_overrides.clear()
        transaction.rollback()
        connection.close()
