> Latest results: [final backend integration](#final-backend-integration).
> Earlier sections preserve the original PostgreSQL/RAG foundation measurements.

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

## Final backend integration

Verified 2026-12-14 on `feature/backend-final-integration`, updated to merged
PR #6 at `4c4105d` before publication. Work is in a separate worktree; the original chat worktree and its
uncommitted startup helpers are preserved. No teammate-owned agent/MCP/frontend logic, schema or ingestion source was
changed; the workflow executor’s missing final newline was normalized for Ruff.

### Backend changes verified

- Typed support outcomes/receipts, including `MCP`, `workflow_executed`, and
  `workflow_blocked`, appear in OpenAPI. The original nested MCP keys remain intact.
- Workflow success includes the actual `TicketDetail` read from FastAPI's own
  database, including creation event, status, team, and timezone-aware timestamps.
- Missing receipt tickets produce `502 WORKFLOW_DATABASE_MISMATCH`; missing
  creation history and unavailable verification databases cannot produce success.
- Raised graph/MCP failures and timeouts produce safe 502/503/504 envelopes, with
  unknown-write/retry guidance. No raw SQL/provider messages or credentials are echoed.
- A reported retrieval outage produces 503, while a genuine no-evidence escalation
  or blocked action remains an explicit HTTP 200 outcome.
- Python packaging now discovers the existing MCP namespace and Alembic resources.
  The wheel was built, inspected, and imported outside the checkout with editable
  import hooks disabled. No MCP implementation rewrite was needed.

### Actual results

| Check | Actual result |
| --- | --- |
| Full pytest, including browser opt-in | **96 passed, 0 unexpected failures, 0 skipped, 2 xfailed** |
| Backend support-contract regression tests (subset) | 19 passed |
| Real support-system integration tests (subset) | 9 passed, 2 xfailed |
| Existing desktop/mobile Playwright (inside pytest wrapper) | 20 passed |
| Existing frontend Vitest | 22 passed |
| TypeScript / ESLint / Prettier | Passed |
| Production `npm run build` | Passed with default Turbopack in this worktree |
| Ruff lint / formatting | Passed |
| Alembic upgrade/downgrade/schema tests and `command.check` | Passed; no new upgrade operations |
| Current migration | `0002_pgvector`; no schema change introduced |
| RAG evaluation CLI | Recall@3 = **1.00**, 25 synthetic questions |
| Python wheel build/import/resources | Passed |

The browser wrapper and its 20 browser cases are not independent additional
backend scenarios. Expected failures are not counted as passes. Browser tests
verify current data flows and simulated chat; they do not establish that shared
main's chat calls the real agents. All real graph/MCP checks below used actual
HTTP services and PostgreSQL; unit doubles are identified separately.

The first isolated Alembic check reflected a qualified version table as an
unqualified duplicate. The test setup was corrected to check the current schema's
version table before read-only autogeneration; production migrations were unchanged.

### Required scenarios and owner-specific failures

| Scenario | Observed result | Status/owner |
| --- | --- | --- |
| A: `My VPN keeps disconnecting.` | HTTP 200, Intake → Knowledge, actual pgvector passages and source references, extractive mode | Verified |
| B: `Create a support ticket for my VPN.` | HTTP 200 **guidance**, not a ticket workflow | Strict expected failure; Noel |
| Supplemental: `Create a ticket for my VPN.` | Actual Workflow → MCP; persistent Open ticket assigned to Network Operations; GET/list reads match receipt and creation event | Verified with matching database configuration |
| C: `My VPN still isn't working. I need IT support.` | HTTP 200 **guidance**, not escalation | Strict expected failure; Noel |
| Recognized: `VPN still not working` | `escalation_pending`, no ticket/notification | Actual behavior verified; persistent escalation remains Noel's unfinished work |
| Exported API database differs from child dotenv | PR #6 forwards the canonical API URL; ticket is verified/read in the API schema; conflicting dotenv schema has zero tickets | Regression verified after Santos’s fix |
| Invalid receipt names a ticket absent from API database | Injected receipt tested against real PostgreSQL returns 502 rather than success | Backend safeguard verified |
| API/MCP database has no tables | PR #6 reports a tool outage; backend returns safe 503 rather than a successful policy block or a false no-write claim | Verified |
| Retrieval database unavailable | Safe `503 KNOWLEDGE_UNAVAILABLE` | Verified |

`tests/integration/test_support_system.py` contains the real scenarios and two
`xfail(strict=True)` markers. When an owner resolves an upstream issue, a strict
unexpected pass deliberately signals that the marker needs removal after review.
Tests do not rewrite Noel's issue text or patch Santos's executor into a mock success.

### Reproduce

Install the declared `.[dev,rag,agents]` extras and prepare PostgreSQL as in the
root README. Populate the pinned model cache once, then:

```sh
HF_HUB_OFFLINE=1 RESOLVE_ENABLE_OPENAI=0 LANGSMITH_TRACING=false \
TEST_DATABASE_URL=postgresql+psycopg://resolve@127.0.0.1:55433/resolve \
.venv/bin/python -m pytest tests/integration/test_support_system.py -v -s
```

For the full run, build the unchanged frontend first (`npm ci`, `npm run build`
in `frontend/`), install Playwright Chromium if needed, and run from the root:

```sh
HF_HUB_OFFLINE=1 RESOLVE_ENABLE_OPENAI=0 LANGSMITH_TRACING=false \
TEST_DATABASE_URL=postgresql+psycopg://resolve@127.0.0.1:55433/resolve \
RUN_FRONTEND_INTEGRATION=1 .venv/bin/python -m pytest -q -s
```

Only owned `resolve_test_*` schemas are created and cleaned up. Real MCP tests use
isolated working-directory `.env` files. Unmigrated/fault API URLs exclude `public`,
and PR #6 forwards those URLs to the child; missing tables in failure probes
cannot fall back to existing demo records. Existing datasets,
environment files, worktrees, and servers are not replaced. The tests create only
fictional records. No paid API was invoked. Recall measures retrieval on a small
closed corpus, not independent generated-answer accuracy.

### Demo readiness

The backend supports real retrieval and a recognized MCP ticket request with a
verified common database. It is not evidence that the exact required B/C wording,
persistent escalation, or real website chat is complete. Noel owns those intent/
escalation gaps; Santos’s database forwarding fix is verified, while execution
deadlines and further MCP changes remain his responsibility; the
frontend developer owns support forwarding and the updated response parser. See
the [integration contract and startup guide](backend-integration.md#support-orchestration-api).
