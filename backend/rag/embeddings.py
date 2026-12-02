"""Pinned local sentence-transformers CPU embeddings; no paid API credentials."""

from functools import lru_cache

import numpy as np

from backend.core.config import get_settings
from backend.rag.config import EMBEDDING_DIMENSIONS, MODEL_NAME, MODEL_REVISION


def validate_vectors(vectors, expected_count: int) -> np.ndarray:
    values = np.asarray(vectors, dtype=np.float32)
    if values.shape != (expected_count, EMBEDDING_DIMENSIONS):
        raise ValueError(f"Expected {expected_count} vectors of dimension {EMBEDDING_DIMENSIONS}")
    if not np.isfinite(values).all() or np.any(np.linalg.norm(values, axis=1) < 1e-8):
        raise ValueError("Embeddings must be finite and nonzero")
    return values


class LocalEmbedder:
    model_name = MODEL_NAME
    revision = MODEL_REVISION
    dimensions = EMBEDDING_DIMENSIONS

    def __init__(self, cache_directory: str):
        from sentence_transformers import SentenceTransformer

        self.model = SentenceTransformer(
            MODEL_NAME,
            revision=MODEL_REVISION,
            cache_folder=cache_directory,
            device="cpu",
            trust_remote_code=False,
        )
        dimension_method = getattr(self.model, "get_embedding_dimension", None)
        dimension = (
            dimension_method()
            if dimension_method
            else self.model.get_sentence_embedding_dimension()
        )
        if dimension != EMBEDDING_DIMENSIONS:
            raise ValueError("Embedding model dimensions differ from the schema")

    def encode(self, texts: list[str]) -> np.ndarray:
        if not texts or any(not text.strip() for text in texts):
            raise ValueError("At least one nonblank text is required")
        # Do not silently truncate text while returning a larger supposedly embedded chunk.
        tokens = self.model.tokenizer(texts, truncation=False, padding=False)["input_ids"]
        if any(len(row) > self.model.max_seq_length for row in tokens):
            raise ValueError(
                "Text exceeds the pinned model token limit; use smaller chunks or queries"
            )
        return validate_vectors(
            self.model.encode(
                texts,
                normalize_embeddings=True,
                convert_to_numpy=True,
                show_progress_bar=False,
            ),
            len(texts),
        )


@lru_cache
def get_embedder() -> LocalEmbedder:
    return LocalEmbedder(get_settings().embedding_cache_directory)
