"""Relational records. No passwords or access tokens are stored."""

import uuid
from datetime import UTC, datetime

from pgvector.sqlalchemy import Vector
from sqlalchemy import (
    JSON,
    Boolean,
    CheckConstraint,
    DateTime,
    Enum,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    Uuid,
)
from sqlalchemy.orm import Mapped, mapped_column

from backend.db.base import Base
from backend.domain import Category, Outcome, Priority, Role, Severity, TicketStatus
from backend.rag.config import EMBEDDING_DIMENSIONS, MODEL_NAME, MODEL_REVISION, PROFILE_ID


def utcnow() -> datetime:
    return datetime.now(UTC)


def vocabulary(enum_type: type, name: str) -> Enum:
    return Enum(
        enum_type,
        name=name,
        native_enum=False,
        create_constraint=True,
        values_callable=lambda items: [item.value for item in items],
        validate_strings=True,
    )


class User(Base):
    __tablename__ = "users"
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    display_name: Mapped[str] = mapped_column(String(80))
    email: Mapped[str] = mapped_column(String(254), unique=True)
    role: Mapped[Role] = mapped_column(vocabulary(Role, "user_role"), default=Role.EMPLOYEE)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    synthetic: Mapped[bool] = mapped_column(Boolean, default=True)
    __table_args__ = (
        CheckConstraint("length(trim(display_name)) > 0", name="user_name_not_empty"),
    )


class Ticket(Base):
    __tablename__ = "tickets"
    id: Mapped[str] = mapped_column(String(48), primary_key=True)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"))
    title: Mapped[str] = mapped_column(String(120))
    description: Mapped[str] = mapped_column(Text)
    category: Mapped[Category] = mapped_column(vocabulary(Category, "ticket_category"))
    priority: Mapped[Priority] = mapped_column(vocabulary(Priority, "ticket_priority"))
    status: Mapped[TicketStatus] = mapped_column(vocabulary(TicketStatus, "ticket_status"))
    team: Mapped[str] = mapped_column(String(80))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    synthetic: Mapped[bool] = mapped_column(Boolean, default=True)
    __table_args__ = (
        CheckConstraint("length(trim(title)) >= 3", name="ticket_title_not_empty"),
        CheckConstraint("length(trim(description)) >= 5", name="ticket_description_not_empty"),
        CheckConstraint("updated_at >= created_at", name="ticket_time_order"),
        Index("ix_tickets_status_created", "status", "created_at"),
        Index("ix_tickets_category", "category"),
        Index("ix_tickets_user_id", "user_id"),
    )


class TicketEvent(Base):
    __tablename__ = "ticket_events"
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    ticket_id: Mapped[str] = mapped_column(ForeignKey("tickets.id", ondelete="CASCADE"), index=True)
    previous_status: Mapped[TicketStatus | None] = mapped_column(
        vocabulary(TicketStatus, "event_previous_status"),
        nullable=True,
    )
    new_status: Mapped[TicketStatus] = mapped_column(vocabulary(TicketStatus, "event_new_status"))
    event_type: Mapped[str] = mapped_column(String(24))
    timestamp: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    __table_args__ = (
        CheckConstraint(
            "event_type IN ('created', 'updated', 'status_changed', 'imported')",
            name="event_type_valid",
        ),
    )


class SystemLog(Base):
    __tablename__ = "system_logs"
    id: Mapped[str] = mapped_column(String(48), primary_key=True)
    service: Mapped[str] = mapped_column(String(80))
    severity: Mapped[Severity] = mapped_column(vocabulary(Severity, "log_severity"))
    error_code: Mapped[str | None] = mapped_column(String(50))
    description: Mapped[str] = mapped_column(Text)
    timestamp: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    synthetic: Mapped[bool] = mapped_column(Boolean, default=True)
    __table_args__ = (
        Index("ix_logs_service_severity", "service", "severity"),
        CheckConstraint("length(trim(description)) > 0", name="log_description_not_empty"),
    )


class Feedback(Base):
    __tablename__ = "user_feedback"
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    ticket_id: Mapped[str | None] = mapped_column(
        ForeignKey("tickets.id", ondelete="RESTRICT"), index=True
    )
    interaction_ref: Mapped[str | None] = mapped_column(String(100), nullable=True)
    rating: Mapped[int] = mapped_column(Integer)
    resolution_outcome: Mapped[Outcome] = mapped_column(vocabulary(Outcome, "feedback_outcome"))
    timestamp: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    __table_args__ = (
        CheckConstraint("rating BETWEEN 1 AND 5", name="feedback_rating_range"),
        CheckConstraint(
            "ticket_id IS NOT NULL OR interaction_ref IS NOT NULL",
            name="feedback_reference_required",
        ),
    )


class KnowledgeArticle(Base):
    __tablename__ = "knowledge_articles"
    id: Mapped[str] = mapped_column(String(60), primary_key=True)
    title: Mapped[str] = mapped_column(String(180))
    category: Mapped[Category] = mapped_column(vocabulary(Category, "article_category"), index=True)
    summary: Mapped[str] = mapped_column(String(500))
    content: Mapped[str] = mapped_column(Text)
    steps: Mapped[list[str]] = mapped_column(JSON)
    source_reference: Mapped[str] = mapped_column(String(200))
    read_minutes: Mapped[int] = mapped_column(Integer)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    approved: Mapped[bool] = mapped_column(Boolean, default=False)
    synthetic: Mapped[bool] = mapped_column(Boolean, default=True)
    __table_args__ = (CheckConstraint("read_minutes > 0", name="article_read_minutes_positive"),)


class IngestionRun(Base):
    __tablename__ = "ingestion_runs"
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    finished_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    status: Mapped[str] = mapped_column(String(24), default="running")
    counts: Mapped[dict] = mapped_column(JSON, default=dict)
    errors: Mapped[list[dict]] = mapped_column(JSON, default=list)


class EmbeddingProfile(Base):
    __tablename__ = "embedding_profiles"
    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    model_name: Mapped[str] = mapped_column(String(120))
    revision: Mapped[str] = mapped_column(String(64))
    dimensions: Mapped[int] = mapped_column(Integer)
    chunk_version: Mapped[str] = mapped_column(String(60))
    __table_args__ = (
        CheckConstraint(f"id = '{PROFILE_ID}'", name="single_embedding_profile"),
        CheckConstraint(f"model_name = '{MODEL_NAME}'", name="embedding_model_pinned"),
        CheckConstraint(f"revision = '{MODEL_REVISION}'", name="embedding_revision_pinned"),
        CheckConstraint(f"dimensions = {EMBEDDING_DIMENSIONS}", name="embedding_dimensions_pinned"),
    )


class DocumentChunk(Base):
    __tablename__ = "document_chunks"
    id: Mapped[str] = mapped_column(String(128), primary_key=True)
    document_id: Mapped[str] = mapped_column(
        ForeignKey("knowledge_articles.id", ondelete="CASCADE"),
        index=True,
    )
    profile_id: Mapped[str] = mapped_column(
        ForeignKey("embedding_profiles.id", ondelete="RESTRICT"),
    )
    chunk_index: Mapped[int] = mapped_column(Integer)
    text: Mapped[str] = mapped_column(Text)
    embedding: Mapped[list[float]] = mapped_column(Vector(EMBEDDING_DIMENSIONS))
    __table_args__ = (
        CheckConstraint("chunk_index >= 0", name="chunk_index_nonnegative"),
        CheckConstraint("length(trim(text)) > 0", name="chunk_text_not_empty"),
        # Cosine distance is undefined for a zero vector.
        CheckConstraint("vector_norm(embedding) > 0", name="chunk_vector_nonzero"),
        Index("uq_document_chunk_index", "document_id", "chunk_index", unique=True),
    )
