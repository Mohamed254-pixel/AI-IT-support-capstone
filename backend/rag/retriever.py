"""Exact pgvector cosine retrieval. No language model or generated answers."""

from functools import lru_cache

from sqlalchemy import Engine, delete, func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from backend.db.models import DocumentChunk, EmbeddingProfile, KnowledgeArticle
from backend.db.session import get_engine
from backend.domain import Category
from backend.rag.chunking import chunk_document
from backend.rag.config import (
    CHUNK_VERSION,
    EMBEDDING_DIMENSIONS,
    MODEL_NAME,
    MODEL_REVISION,
    PROFILE_ID,
)
from backend.rag.embeddings import get_embedder, validate_vectors
from backend.schemas import SearchHit, SyntheticArticle


class IndexConfigurationError(RuntimeError):
    """Never search or write an incompatible embedding space."""


def check_profile(profile: EmbeddingProfile) -> None:
    expected = (MODEL_NAME, MODEL_REVISION, EMBEDDING_DIMENSIONS, CHUNK_VERSION)
    actual = (profile.model_name, profile.revision, profile.dimensions, profile.chunk_version)
    if actual != expected:
        raise IndexConfigurationError(
            "Embedding profile differs; explicit migration/reindex required"
        )


class KnowledgeRetriever:
    def __init__(self, engine: Engine):
        if engine.dialect.name != "postgresql":
            raise ValueError("Knowledge retrieval requires PostgreSQL with pgvector")
        self.engine = engine

    def index_documents(self, session: Session, articles: list[SyntheticArticle]) -> dict[str, int]:
        """Called within the pipeline transaction. Caller owns commit and rollback."""
        session.execute(
            insert(EmbeddingProfile)
            .values(
                id=PROFILE_ID,
                model_name=MODEL_NAME,
                revision=MODEL_REVISION,
                dimensions=EMBEDDING_DIMENSIONS,
                chunk_version=CHUNK_VERSION,
            )
            .on_conflict_do_nothing(index_elements=[EmbeddingProfile.id])
        )
        check_profile(session.get(EmbeddingProfile, PROFILE_ID))
        written = 0
        skipped = 0
        for article in articles:
            if not article.approved:
                session.execute(
                    delete(DocumentChunk).where(DocumentChunk.document_id == article.id)
                )
                continue
            chunks = chunk_document(article)
            current = set(
                session.scalars(
                    select(DocumentChunk.id).where(
                        DocumentChunk.document_id == article.id,
                    )
                )
            )
            if current == {chunk.id for chunk in chunks}:
                skipped += 1
                continue
            vectors = validate_vectors(
                get_embedder().encode([chunk.text for chunk in chunks]), len(chunks)
            )
            # Replace each changed document atomically; removed/edited chunks cannot linger.
            session.execute(delete(DocumentChunk).where(DocumentChunk.document_id == article.id))
            for index, (chunk, vector) in enumerate(zip(chunks, vectors, strict=True)):
                session.add(
                    DocumentChunk(
                        id=chunk.id,
                        document_id=article.id,
                        profile_id=PROFILE_ID,
                        chunk_index=index,
                        text=chunk.text,
                        embedding=vector.tolist(),
                    )
                )
            session.flush()
            written += len(chunks)
        return {
            "documents": sum(article.approved for article in articles),
            "chunks_written": written,
            "documents_unchanged": skipped,
            "stored_chunks": session.scalar(select(func.count()).select_from(DocumentChunk)),
        }

    def search(
        self, query: str, top_k: int = 3, category: Category | None = None
    ) -> list[SearchHit]:
        if not 1 <= top_k <= 10 or not query.strip() or len(query) > 2000:
            raise ValueError(
                "Require a nonblank query of at most 2000 characters and top_k in 1..10"
            )
        with Session(self.engine) as session:
            profile = session.get(EmbeddingProfile, PROFILE_ID)
            if profile is None:
                return []
            check_profile(profile)
            vector = get_embedder().encode([query])[0].tolist()
            distance = DocumentChunk.embedding.cosine_distance(vector).label("distance")
            statement = (
                select(DocumentChunk, KnowledgeArticle, distance)
                .join(
                    KnowledgeArticle,
                    KnowledgeArticle.id == DocumentChunk.document_id,
                )
                .where(KnowledgeArticle.approved.is_(True), DocumentChunk.profile_id == PROFILE_ID)
            )
            if category is not None:
                statement = statement.where(KnowledgeArticle.category == category)
            rows = session.execute(statement.order_by(distance, DocumentChunk.id).limit(top_k))
            return [
                SearchHit(
                    chunk_id=chunk.id,
                    document_id=article.id,
                    title=article.title,
                    article_steps=article.steps,
                    text=chunk.text,
                    source_reference=article.source_reference,
                    category=article.category,
                    distance=float(value),
                )
                for chunk, article, value in rows
            ]


@lru_cache
def get_retriever() -> KnowledgeRetriever:
    return KnowledgeRetriever(get_engine())
