# Backend, data engineering, and retrieval architecture

## Database

PostgreSQL 16+ is the single persistence system. pgvector is installed in the
`public` schema by migration `0002_pgvector`. The Python `pgvector` package supplies
the SQLAlchemy `Vector(384)` type and cosine-distance expression. There is no
separate vector database. Migrations are frozen schema changes, not runtime calls
to `Base.metadata.create_all()`.

```mermaid
erDiagram
    users ||--o{ tickets : reports
    tickets ||--o{ ticket_events : records
    tickets ||--o{ user_feedback : receives
    knowledge_articles ||--o{ document_chunks : contains
    embedding_profiles ||--o{ document_chunks : defines
    users {
        uuid id PK
        string display_name
        string email UK
        string role
        timestamptz created_at
        bool synthetic
    }
    tickets {
        string id PK
        uuid user_id FK
        string title
        text description
        string category
        string priority
        string status
        string team
        timestamptz created_at
        timestamptz updated_at
        bool synthetic
    }
    ticket_events {
        uuid id PK
        string ticket_id FK
        string previous_status
        string new_status
        string event_type
        timestamptz timestamp
    }
    system_logs {
        string id PK
        string service
        string severity
        string error_code
        text description
        timestamptz timestamp
        bool synthetic
    }
    user_feedback {
        uuid id PK
        string ticket_id FK
        string interaction_ref
        int rating
        string resolution_outcome
        timestamptz timestamp
    }
    knowledge_articles {
        string id PK
        string title
        string category
        text content
        json steps
        string source_reference
        bool approved
        bool synthetic
    }
    document_chunks {
        string id PK
        string document_id FK
        string profile_id FK
        int chunk_index
        text text
        vector384 embedding
    }
    embedding_profiles {
        string id PK
        string model_name
        string revision
        int dimensions
        string chunk_version
    }
    ingestion_runs {
        uuid id PK
        timestamptz started_at
        timestamptz finished_at
        string status
        json counts
        json errors
    }
```

String enums become database CHECK constraints. Foreign keys protect ticket users,
ticket events/feedback, and chunk ownership. Users have unique email addresses.
Feedback requires a ticket or interaction reference and a 1–5 rating. Ticket times
must be ordered. Ticket titles/descriptions and chunk text cannot be blank. A
document/index position is unique, vectors must have 384 dimensions and nonzero
norm, and embedding profile model/revision/dimension values are pinned by checks.
Indexes support status/created-time, category, user, event-ticket, log-time, and
article/chunk lookups. All event timestamps are timezone aware.

API ticket changes take a row lock and record an event in the same transaction.
Unchanged PATCH requests do not create duplicate events. Assignment is derived from
category; clients cannot choose arbitrary user IDs or support teams.

## Pipeline

```mermaid
flowchart TD
    GEN[Seed 254 + original fictional guides] --> RAW[data/raw/synthetic JSONL + checksums]
    RAW --> VAL[Pydantic validation and normalization]
    VAL --> DEDUP[Deduplicate IDs and check references]
    DEDUP --> CLEAN[data/processed/synthetic]
    DEDUP --> ERR[Sanitized validation errors]
    CLEAN --> TX[PostgreSQL transaction + ingestion advisory lock]
    TX --> RECORDS[Insert users, tickets, logs, import events]
    TX --> DOCS[Upsert knowledge documents]
    DOCS --> CHUNKS[Approved text windows: 120 words / 24 overlap]
    CHUNKS --> EMB[Local pinned MiniLM embeddings: 384 dimensions]
    EMB --> VECTORS[pgvector chunks and embedding profile]
    RECORDS --> COMMIT[Commit together or roll back]
    VECTORS --> COMMIT
    ERR --> AUDIT[PostgreSQL ingestion_runs + local JSON report]
    COMMIT --> AUDIT
```

Generation is deterministic, uses a private seeded random generator and fixed
November 2026 timestamps, and uses only fictional employees at `example.com`.
Every generated record has `synthetic: true`. The guide corpus is original text,
not copied company documentation or third-party datasets. JSONL manifests contain
counts and SHA-256 checksums. Only generator/source-guide code is tracked.

Normalization maps supported category/status/priority spelling and case to the
shared vocabulary. Validation rejects blank required fields, malformed/future or
timezone-naive timestamps, unknown categories, non-synthetic records, invalid
email domains, and missing user/article references. Identical repeated IDs are
deduplicated; conflicting duplicates are reported and the first valid record is
retained. Validation errors record file, line, field names, and error codes without
raw rejected text. Valid records can load when other records fail validation; such
runs are explicitly `completed_with_errors` and the ingestion CLI exits with code 2.

The database phase is serialized with a transaction-scoped advisory lock.
PostgreSQL `ON CONFLICT` protects IDs. Existing tickets/users/logs are preserved,
including API edits. Article metadata is updated; content-addressed chunk IDs let
unchanged documents skip re-embedding. Changed guides replace obsolete chunks;
revoked approval deletes the guide's vectors. SQL data and vector writes share one
transaction. On indexing or database failure, all business writes roll back, while
the independent ingestion audit persists a failure and zero committed insert counts.

Removing a guide file from a later input batch does not delete an existing guide.
Set `approved: false` explicitly to revoke it. Ingestion is a small synchronous CLI
job; there is no Airflow, queue, or unnecessary distributed transaction system.

## Embedding space and semantic retrieval

- Model: `sentence-transformers/all-MiniLM-L6-v2`.
- Pinned repository revision: `1110a243fdf4706b3f48f1d95db1a4f5529b4d41`.
- Output: 384-dimensional float32, normalized, finite, nonzero vectors on CPU.
- Chunking profile: `words120-overlap24-title-v1`; each window includes its title.
- The model limit is 256 wordpiece tokens. Oversized chunks/queries are rejected
  rather than silently truncated. Long technical tokens may need smaller chunks.
- Model artifacts download to ignored `data/models/` on first use; inference runs
  locally, with no paid credentials. `HF_HUB_OFFLINE=1` uses a populated cache offline.

The database allows one named profile, pins its model/revision/dimensions, and uses
`vector(384)` for chunk embeddings. The retriever verifies model metadata and the
chunking profile before every search or index load. Changing models requires a
deliberate migration and complete reindex; environment variables cannot silently
select a different embedding model for old vectors.

Queries are encoded with the same model and searched with pgvector cosine
distance (`<=>`), with approval and optional category filtering in SQL. Results
include the relevant chunk, article metadata, source reference, and explicitly
labeled distance. Lower cosine distance indicates greater vector similarity; it
is not a probability or answer confidence score. Exact nearest-neighbor search is
appropriate for this 18-guide corpus. An ANN/HNSW index is deferred until data and
latency measurements justify one.

The retriever returns evidence only. Noel’s LangGraph Knowledge node imports this
retriever and currently returns extracts by default. Optional generation remains
separate and is not required for local testing. Santos’s WorkflowExecutor calls
an actual stdio MCP server for ticket creation. Escalation still recommends human
review rather than creating a persistent ticket.

## Backend integration boundary

`POST /api/support` validates the graph result against `backend/api/support_schemas.py`.
FastAPI owns HTTP errors and response validation, not intent rewriting or MCP
execution policy. Successful workflow responses include a `ticket` read back from
FastAPI’s configured database, including timestamps and event history. A missing
record or creation event is rejected instead of being presented as verified success.

```mermaid
flowchart LR
  API[FastAPI /api/support] --> G[Noel: LangGraph]
  G --> K[Knowledge node / existing retriever]
  K --> PG[(PostgreSQL + pgvector)]
  G --> W[Santos: WorkflowExecutor]
  W --> C[MCP ClientSession]
  C --> S[MCP stdio server]
  S --> PG
  G --> V[Backend response validation]
  V --> R[Read ticket from API database]
  R --> PG
```

No schema or ingestion change is needed. See the [API/configuration contract](backend-integration.md#support-orchestration-api)
and [current verification](backend-verification.md#final-backend-integration).
The backend’s visibility check detects database mismatch but cannot undo a write
that an MCP child committed to another database. Santos’s PR #6 now forwards the
canonical database URL, verified with a conflicting dotenv regression test.
Execution deadlines, retry policy, and any further MCP client changes remain
Santos’s responsibility.

Primary implementation references: [pgvector](https://github.com/pgvector/pgvector),
[pgvector Python/SQLAlchemy](https://github.com/pgvector/pgvector-python), and the
[MiniLM model card](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2).
