import json

import pytest
from sqlalchemy import func, select, text
from sqlalchemy.exc import DBAPIError, IntegrityError
from sqlalchemy.orm import Session

from backend.data_engineering.generate import generate_records, write_dataset
from backend.data_engineering.pipeline import IngestionFailure, run_pipeline
from backend.db.models import (
    DocumentChunk,
    EmbeddingProfile,
    IngestionRun,
    KnowledgeArticle,
    Ticket,
    TicketEvent,
)
from backend.domain import Category, TicketStatus
from backend.rag.config import EMBEDDING_DIMENSIONS, PROFILE_ID
from backend.rag.embeddings import get_embedder
from backend.rag.evaluate import evaluate_retrieval
from backend.rag.retriever import IndexConfigurationError, KnowledgeRetriever, check_profile
from backend.schemas import EvaluationScenario

pytestmark = [pytest.mark.postgres, pytest.mark.rag]


def test_real_embedding_dimensions_and_retrieval_quality(seeded_engine):
    vectors = get_embedder().encode(["My VPN keeps disconnecting", "Outlook inbox will not sync"])
    assert vectors.shape == (2, EMBEDDING_DIMENSIONS)
    retriever = KnowledgeRetriever(seeded_engine)
    scenarios = [EvaluationScenario.model_validate(row) for row in generate_records()["evaluation"]]
    report = evaluate_retrieval(retriever, scenarios)
    assert report["scenarioCount"] == 25
    assert report["generationEvaluated"] is False
    # 0.70 is a regression threshold, not a claimed measured score.
    assert report["value"] >= 0.70
    hits = retriever.search("VPN gateway is unavailable", category=Category.VPN)
    assert hits and all(hit.category == Category.VPN for hit in hits)
    assert all(
        hit.distance_metric == "cosine" and hit.source_reference.startswith("synthetic://")
        for hit in hits
    )


def test_pipeline_rerun_preserves_edits_and_document_replacement(migrated_engine, tmp_path):
    raw, processed = tmp_path / "raw", tmp_path / "processed"
    write_dataset(raw)
    retriever = KnowledgeRetriever(migrated_engine)
    first = run_pipeline(migrated_engine, retriever, raw, processed)
    assert first["inserted"]["tickets"] == 200
    with Session(migrated_engine) as session, session.begin():
        session.get(Ticket, "IT-SYN-0001").status = TicketStatus.RESOLVED
    second = run_pipeline(migrated_engine, retriever, raw, processed)
    assert all(count == 0 for count in second["inserted"].values())
    assert second["index"]["chunks_written"] == 0
    assert second["index"]["documents_unchanged"] == 18
    assert second["index"]["stored_chunks"] == first["index"]["stored_chunks"]
    with Session(migrated_engine) as session:
        assert session.get(Ticket, "IT-SYN-0001").status == TicketStatus.RESOLVED
        assert session.scalar(select(func.count()).select_from(TicketEvent)) == 200
        assert session.scalar(select(func.count()).select_from(IngestionRun)) == 2
        old_ids = set(
            session.scalars(
                select(DocumentChunk.id).where(DocumentChunk.document_id == "kb-vpn-disconnect")
            )
        )
    path = raw / "knowledge.jsonl"
    docs = [json.loads(line) for line in path.read_text().splitlines()]
    docs[0]["content"] = docs[0]["content"].replace("ten seconds", "twenty seconds")
    docs[1]["approved"] = False
    path.write_text("".join(json.dumps(row) + "\n" for row in docs))
    run_pipeline(migrated_engine, retriever, raw, processed)
    with Session(migrated_engine) as session:
        new_ids = set(
            session.scalars(
                select(DocumentChunk.id).where(DocumentChunk.document_id == docs[0]["id"])
            )
        )
        assert old_ids != new_ids
        assert not list(
            session.scalars(
                select(DocumentChunk.id).where(DocumentChunk.document_id == docs[1]["id"])
            )
        )


def test_index_failure_rolls_back_all_business_rows(migrated_engine, tmp_path):
    class BrokenIndexer:
        def index_documents(self, session, articles):
            raise RuntimeError("private details must not be persisted in reports")

    write_dataset(tmp_path / "raw")
    with pytest.raises(IngestionFailure):
        run_pipeline(migrated_engine, BrokenIndexer(), tmp_path / "raw", tmp_path / "processed")
    with Session(migrated_engine) as session:
        assert session.scalar(select(func.count()).select_from(Ticket)) == 0
        assert session.scalar(select(func.count()).select_from(KnowledgeArticle)) == 0
        run = session.scalar(select(IngestionRun))
        assert run.status == "failed"
        assert run.counts["inserted"]["tickets"] == 0
        assert "private details" not in json.dumps(run.errors)


def test_database_rejects_wrong_vector_dimension_and_profile(seeded_engine):
    with seeded_engine.begin() as connection:
        with pytest.raises(DBAPIError):
            connection.execute(
                text(
                    "UPDATE document_chunks SET embedding='[1,2,3]' "
                    "WHERE id=(SELECT id FROM document_chunks LIMIT 1)"
                )
            )
    with seeded_engine.begin() as connection:
        with pytest.raises(IntegrityError):
            connection.execute(text("UPDATE embedding_profiles SET dimensions=768"))
    with seeded_engine.begin() as connection:
        with pytest.raises(IntegrityError):
            connection.execute(text("UPDATE embedding_profiles SET model_name='different-model'"))
    with Session(seeded_engine) as session:
        profile = session.get(EmbeddingProfile, PROFILE_ID)
        session.expunge(profile)
        profile.revision = "different-revision"
        with pytest.raises(IndexConfigurationError):
            check_profile(profile)


def test_empty_index_and_query_validation(migrated_engine):
    retriever = KnowledgeRetriever(migrated_engine)
    assert retriever.search("VPN disconnected") == []
    with pytest.raises(ValueError):
        retriever.search(" ")
    with pytest.raises(ValueError):
        retriever.search("VPN", top_k=0)
