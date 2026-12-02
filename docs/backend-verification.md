# Actual Task 3 verification — PostgreSQL + pgvector

Verified locally after the pgvector architecture change. Results below are
measurements of the implemented foundation, not a claim that agents or a full
support system are running.

## Environment and migrations

- Python 3.13.5; PostgreSQL 16.16; pgvector extension 0.8.7.
- Dedicated Docker service from `compose.backend.yaml`, bound to loopback port 55433.
- Migrations applied through `0002_pgvector`; `alembic check` reported no new
  upgrade operations. Offline SQL generation also succeeded.
- The model cache was populated from the pinned public model revision, then
  ingestion/evaluation/tests were rerun with `HF_HUB_OFFLINE=1`.

## Persisted synthetic records

| Table | Verified count |
| --- | ---: |
| users | 20 |
| tickets | 200 |
| ticket_events | 200 |
| system_logs | 150 |
| knowledge_articles | 18 |
| document_chunks | 21 |
| embedding_profiles | 1 |
| ingestion_runs | 2 successful load/rerun audits |

All stored chunk vectors had dimension **384**. The second ingestion inserted
zero users/tickets/logs/articles, wrote zero new chunks, and reported all 18
documents unchanged. Counts remained stable after the final isolated test run.
The manifest and sanitized local reports are in ignored `data/raw/synthetic/`,
`data/processed/synthetic/`, and `data/reports/`.

## Retrieval evaluation

`python -m scripts.evaluate_rag` measured **Recall@3 = 1.00** across all **25**
synthetic questions. Each scenario has an explicitly labeled relevant document;
the metric maps the top three chunks to document IDs and averages the fraction
of relevant documents found. The current single-relevant-document scenarios make
this equivalent to a hit rate at three. The test regression threshold is 0.70;
that threshold is not the measured result.

| Sample question | Relevant document found in top 3 |
| --- | --- |
| Why does my VPN keep disconnecting? | `kb-vpn-disconnect`, rank 1 |
| How do I troubleshoot Outlook? | `kb-outlook-sync`, rank 1 |
| What should I do if my account is locked? | `kb-account-lockout`, rank 1 |
| How do I fix Wi-Fi connection problems? | `kb-wifi-connect`, rank 2 |

The complete scenario report is `data/reports/retrieval.json`; source references
and measured cosine distances for sample queries are in
`data/reports/database-verification.json`. This small hand-authored closed corpus
is not an independent real-world benchmark. No generated-answer accuracy,
production latency, or user satisfaction was evaluated.

## Automated and HTTP checks

- **40 pytest tests passed**, including 26 tests using real PostgreSQL and
  pgvector; no SQLite substitution and no skipped integration checks in the full run.
- Coverage includes upgrade/downgrade/schema agreement, database CHECK/FK/unique
  constraints, deterministic generation, normalization, duplicate/error handling,
  chunk overlap, vector shape/finite-value validation, reruns, document updates,
  approval revocation, atomic rollback, model compatibility, semantic retrieval,
  API CRUD/status history/filtering/pagination/feedback, CORS, and sanitized errors.
- Ruff lint and formatting checks passed.
- FastAPI ran on `127.0.0.1:8000`. Real HTTP requests to liveness, ticket and
  knowledge lists, logs, dashboard metrics, and semantic search returned 200.
- HTTP metrics matched PostgreSQL: 200 tickets, comprising 47 open, 40 in progress,
  48 resolved, and 65 escalated; 18 knowledge articles and 150 logs.

The initial test fixture found the public Alembic version table through its search
path. That fixture issue was fixed by explicitly qualifying each test schema's
version table and asserting the schema name. The disposable synthetic demo schema
was rebuilt from deterministic records, then all tests were rerun successfully.
Only uniquely generated `resolve_test_*` schemas are dropped during test cleanup;
the shared pgvector extension is retained.

## Reproduce

```sh
alembic upgrade head
python -m scripts.generate_data
HF_HUB_OFFLINE=1 python -m scripts.ingest
HF_HUB_OFFLINE=1 python -m scripts.ingest
HF_HUB_OFFLINE=1 python -m scripts.evaluate_rag
HF_HUB_OFFLINE=1 TEST_DATABASE_URL=postgresql+psycopg://resolve@127.0.0.1:55433/resolve python -m pytest -q
ruff check .
ruff format --check .
alembic check
```

Remove `HF_HUB_OFFLINE=1` for the first model download. Without
`TEST_DATABASE_URL`, pytest explicitly skips the PostgreSQL checks; those skips
must not be reported as integration passes. Tests require a database role allowed
to create/drop its test schemas and install pgvector if it is not already enabled.

## Limits and next steps

No real authentication, authorization, employee data, agents, MCP automation,
frontend replacement, or language-model generation is included. Exact vector
search is used for the small corpus; no ANN throughput claims are made. Duplicate
chunks from the same document may occupy multiple top-k results. Add a larger,
independently labeled dataset, document diversity/reranking, measured latency,
contract tests with frontend/agent owners, and production identity/security before
any live rollout. Model changes require an explicit migration and full reindex.
