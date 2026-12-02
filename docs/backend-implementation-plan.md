# Backend implementation plan — PostgreSQL + pgvector

## Decisions and sequence

1. Inspect Git/worktrees and read the frontend contract through `git show`.
   Keep the existing worktree and unfinished backend work. `feature/backend-rag`
   is already based on the latest `origin/main` foundation (`01bb0c4`).
2. Preserve frontend PR #1 and the archived original backend branch/worktree.
3. Keep SQLAlchemy 2.x, Alembic, Psycopg, Pydantic, and FastAPI. Use PostgreSQL
   for users, tickets, ticket events, logs, feedback, knowledge documents, chunks,
   embedding metadata, and ingestion audit runs.
4. Enable pgvector through an additive migration; use `vector(384)` and a single
   pinned MiniLM embedding profile. Start with exact cosine search for this small
   corpus; add ANN indexing only when measurement justifies it.
5. Generate original deterministic synthetic records, validate/normalize/deduplicate
   them, and keep raw and processed outputs separate.
6. Chunk approved guides, generate local sentence-transformers embeddings, and
   commit vectors and document metadata atomically with structured records.
7. Expose the Task 3 local-demo APIs and document intentional frontend differences.
8. Run real PostgreSQL migration/constraint/API/ingestion tests, vector-dimension
   tests, retrieval evaluation, liveness checks, and Ruff checks.

## Completion criteria

- Rerunning ingestion does not duplicate records or undo ticket edits.
- Changed articles cannot leave stale chunks; revoked articles cannot be retrieved.
- Incompatible model/revision/dimensions are rejected, not silently mixed.
- Retrieval returns evidence with labeled distances and source metadata; no answer
  generation, LangGraph, frontend, or MCP implementation is included.
- All measured results distinguish real PostgreSQL/pgvector execution from skips
  and synthetic-data limitations. See `backend-verification.md` for actual results.
- Publishing or merging requires explicit repository-owner approval. Frontend PR #1
  and repository settings remain outside this backend task.

## Deferred work

Authentication, authorization, human-reviewed real company data, live agent events,
language-model answers/citations, workflow consent/auditing, production deployment,
and broader evaluation remain with the team. Agree on API contracts before frontend
integration. A model change requires an explicit schema/profile migration and
complete reindex, never a different environment-variable value against old vectors.
