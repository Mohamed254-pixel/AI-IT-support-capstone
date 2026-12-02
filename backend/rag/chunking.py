"""Deterministic word windows with overlap and content-addressed IDs."""

import hashlib
from dataclasses import dataclass

from backend.schemas import SyntheticArticle


@dataclass(frozen=True)
class Chunk:
    id: str
    document_id: str
    text: str
    title: str
    source_reference: str
    category: str


def chunk_document(article: SyntheticArticle, size: int = 120, overlap: int = 24) -> list[Chunk]:
    if size < 1 or overlap < 0 or overlap >= size:
        raise ValueError("Require size > overlap >= 0")
    if not article.approved:
        raise ValueError("Only approved knowledge articles can be indexed")
    words = article.content.split()
    chunks = []
    for start in range(0, len(words), size - overlap):
        # Prefix each window with the title to preserve topical context.
        text = article.title + "\n\n" + " ".join(words[start : start + size])
        digest = hashlib.sha256(text.encode()).hexdigest()[:20]
        chunks.append(
            Chunk(
                id=f"{article.id}:{start}:{digest}",
                document_id=article.id,
                text=text,
                title=article.title,
                source_reference=article.source_reference,
                category=article.category.value,
            )
        )
        if start + size >= len(words):
            break
    return chunks
