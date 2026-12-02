"""Transactional PostgreSQL records and pgvector embeddings with rerun-safe IDs."""

import json
import uuid
from pathlib import Path

from sqlalchemy import Engine, select, text
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from backend.data_engineering.validation import validate_dataset
from backend.db.models import (
    IngestionRun,
    KnowledgeArticle,
    SystemLog,
    Ticket,
    TicketEvent,
    User,
    utcnow,
)


class IngestionFailure(RuntimeError):
    pass


def run_pipeline(engine: Engine, retriever, source: Path, processed: Path) -> dict:
    if engine.dialect.name != "postgresql":
        raise ValueError("The ingestion pipeline requires PostgreSQL")
    records, validation = validate_dataset(source, processed)
    report = {
        "validation": validation,
        "inserted": {},
        "index": {},
        "errors": list(validation["errors"]),
    }
    with Session(engine) as session:
        run = IngestionRun(status="running", counts={}, errors=[])
        session.add(run)
        session.commit()
        run_id = run.id
    report["runId"] = str(run_id)
    phase = "database"
    try:
        with Session(engine) as session, session.begin():
            # Serialize this small capstone ingestion job, including concurrent reruns.
            session.execute(text("SELECT pg_advisory_xact_lock(254384)"))
            for name, model in [("users", User), ("tickets", Ticket), ("logs", SystemLog)]:
                inserted_ids = []
                for record in records[name]:
                    row = record.model_dump()
                    result = session.execute(
                        insert(model)
                        .values(**row)
                        .on_conflict_do_nothing(
                            index_elements=[model.id],
                        )
                        .returning(model.id)
                    ).scalar_one_or_none()
                    if result is not None:
                        inserted_ids.append(result)
                        if name == "tickets":
                            session.execute(
                                insert(TicketEvent)
                                .values(
                                    id=uuid.uuid5(
                                        uuid.NAMESPACE_URL, f"resolve:import:{record.id}"
                                    ),
                                    ticket_id=record.id,
                                    previous_status=None,
                                    new_status=record.status,
                                    event_type="imported",
                                    timestamp=record.created_at,
                                )
                                .on_conflict_do_nothing(index_elements=[TicketEvent.id])
                            )
                report["inserted"][name] = len(inserted_ids)
            previous_ids = set(session.scalars(select(KnowledgeArticle.id)))
            report["inserted"]["knowledge"] = sum(
                article.id not in previous_ids for article in records["knowledge"]
            )
            for article in records["knowledge"]:
                statement = insert(KnowledgeArticle).values(**article.model_dump())
                session.execute(
                    statement.on_conflict_do_update(
                        index_elements=[KnowledgeArticle.id],
                        set_={
                            key: getattr(statement.excluded, key)
                            for key in type(article).model_fields
                            if key != "id"
                        },
                    )
                )
            phase = "index"
            report["index"] = retriever.index_documents(session, records["knowledge"])
        report["status"] = "completed_with_errors" if report["errors"] else "completed"
    except Exception as error:
        report["status"] = "failed"
        report["rolledBack"] = True
        report["attemptedInserted"] = report["inserted"]
        report["inserted"] = {key: 0 for key in report["inserted"]}
        report["index"] = {}
        report["errors"].append({"phase": phase, "code": type(error).__name__})
    with Session(engine) as session, session.begin():
        run = session.get(IngestionRun, run_id)
        run.status = report["status"]
        run.finished_at = utcnow()
        run.counts = {key: report[key] for key in ["inserted", "index"]}
        run.errors = report["errors"]
    (processed / "ingestion_report.json").write_text(
        json.dumps(report, indent=2) + "\n",
        encoding="utf-8",
    )
    if report["status"] == "failed":
        raise IngestionFailure(
            f"Ingestion {run_id} failed during {phase}; inspect the sanitized report"
        )
    return report
