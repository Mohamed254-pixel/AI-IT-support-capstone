# Data

Local synthetic data and model artifacts are generated here and ignored by Git:

- `raw/synthetic/`: reproducible JSONL and a SHA-256 manifest from seed 254.
- `processed/synthetic/`: validated records and sanitized ingestion/error reports.
- `models/`: pinned public sentence-transformers model cache.
- `reports/`: measured retrieval results, including scenario-level Recall@3.

Original synthetic guides and generator code live in `backend/data_engineering/`.
PostgreSQL + pgvector stores all persisted application records and vector chunks;
there is no separate vector-store directory. Do not commit private documents,
employee records, credentials, models, or local database volumes.
