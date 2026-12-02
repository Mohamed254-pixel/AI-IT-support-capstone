import uuid

import pytest
from alembic.autogenerate import compare_metadata
from alembic.migration import MigrationContext
from sqlalchemy import inspect, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from backend.db.base import Base
from backend.db.models import User, utcnow
from backend.domain import Role
from tests.conftest import migrate

pytestmark = pytest.mark.postgres


@pytest.mark.parametrize(
    "expression",
    [
        "status='Invalid'",
        "category='Invalid'",
        "title=' '",
        "updated_at=created_at - interval '1 day'",
    ],
)
def test_ticket_database_constraints(seeded_engine, expression):
    with seeded_engine.begin() as connection:
        with pytest.raises(IntegrityError):
            connection.execute(text(f"UPDATE tickets SET {expression}"))


def test_migrations_upgrade_downgrade_and_schema_match(migrated_engine):
    engine = migrated_engine
    assert set(inspect(engine).get_table_names()) == {
        "alembic_version",
        "users",
        "tickets",
        "ticket_events",
        "system_logs",
        "user_feedback",
        "knowledge_articles",
        "document_chunks",
        "embedding_profiles",
        "ingestion_runs",
    }
    with engine.connect() as connection:
        assert compare_metadata(MigrationContext.configure(connection), Base.metadata) == []
        assert connection.scalar(text("SELECT extversion FROM pg_extension WHERE extname='vector'"))
    migrate(engine, "base", downgrade=True)
    with engine.connect() as connection:
        schema = connection.scalar(text("SELECT current_schema()"))
    assert inspect(engine).get_table_names(schema=schema) == ["alembic_version"]
    migrate(engine)
    assert "document_chunks" in inspect(engine).get_table_names()


def test_user_email_uniqueness_and_foreign_key(migrated_engine):
    with Session(migrated_engine) as session:
        for _ in range(2):
            session.add(
                User(
                    id=uuid.uuid4(),
                    display_name="Fictional",
                    email="same@example.com",
                    role=Role.EMPLOYEE,
                    created_at=utcnow(),
                    synthetic=True,
                )
            )
        with pytest.raises(IntegrityError):
            session.commit()
    with migrated_engine.begin() as connection:
        with pytest.raises(IntegrityError):
            connection.execute(
                text("""INSERT INTO tickets VALUES (
            'invalid-fk', :user_id, 'Example ticket', 'Fictional description',
            'VPN', 'Low', 'Open', 'Network', now(), now(), true)"""),
                {"user_id": uuid.uuid4()},
            )


@pytest.mark.parametrize(
    "expression",
    [
        "rating=0",
        "rating=6",
        "ticket_id=NULL, interaction_ref=NULL",
        "resolution_outcome='Invalid'",
    ],
)
def test_feedback_database_constraints(migrated_engine, expression):
    with migrated_engine.begin() as connection:
        connection.execute(
            text("""INSERT INTO user_feedback
        (id,ticket_id,interaction_ref,rating,resolution_outcome,timestamp)
        VALUES (:id,NULL,'synthetic-interaction',4,'Resolved',now())"""),
            {"id": uuid.uuid4()},
        )
        with pytest.raises(IntegrityError):
            connection.execute(text(f"UPDATE user_feedback SET {expression}"))
