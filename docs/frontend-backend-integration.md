> Update: default chat now connects to Noel’s graph. See [chat integration](chat-agent-integration.md).
> Simulation statements below describe Phase 4 and now apply to `/chat?mode=demo`.

# Phase 4 — Resolve frontend/backend integration

## Implementation

The integration branch starts at merged `main` commit
`e97f8ed8e3734cd3fadb5bdcf942f7cc1c256776`. Existing worktrees and local planning
notes are preserved. No backend application code, migrations, agent, MCP, or workflow
implementation is replaced. No commit, push, merge, or deployment is part of this task.

```mermaid
flowchart LR
  Browser[Resolve React pages] -->|same-origin /api/resolve| Next[Next.js Route Handler]
  Next -->|allowlisted /api endpoints, no-store| API[FastAPI]
  API --> PG[(PostgreSQL + pgvector)]
  Chat[Chat / agent demos] --> Local[Browser-local demo state]
  API --> Retriever[Pinned local MiniLM retriever]
  Retriever --> PG
```

The adapter accepts GET for tickets, article lists/details, logs, and metrics;
POST for tickets, semantic search, and feedback; PATCH for ticket details. It uses
a server-configured fixed upstream, encoded IDs, no redirects/cookies/authorization
forwarding, no-store responses, bounded JSON bodies and timeouts. It rejects
cross-origin writes using the browser Origin against the incoming Host (Next may
normalize the internal Request URL hostname). This is not authentication.

Real backend DTOs and pagination are separate from legacy chat demo types. The UI
maps ticket records to the existing table presentation while writes send only
backend-owned input fields. Server IDs are kept intact. Read hooks abort superseded
requests, clear stale filtered results, expose loading/errors, and invalidate after
writes. No database failure silently becomes a mock result.

## Contract decisions

- Browser prefix `/api/resolve`; upstream prefix `/api`, superseding `/api/v1`.
- Paginated `{items,total,limit,offset}`, not array-only frontend proposals.
- Global metric counts come from the database, not the loaded ticket page.
  The Overview Open widget explicitly combines Open and In progress.
- Recent exports and common-category bars cover the latest four database tickets,
  explicitly labeled; no global aggregation is inferred from them.
- Ticket IDs, user identity, timestamps, assigned team and creation status are
  server-owned. The profile in Settings is only a preference.
- PATCH supports editable title, description, category, priority and status. Status
  history comes from stored events. Escalated status does not notify a human.
- Semantic evidence includes text, document IDs, source labels and cosine distance.
  It does not become a generated answer or confidence percentage.
- Stored synthetic logs are separate from simulated service health; liveness is
  not interpreted as dependency health.
- Backend field validation errors are retained. A timed-out write can have committed;
  refresh before retrying. Automatic write retries/idempotency keys are not implemented.

## Simulation boundaries

Database seeds are fictional but genuinely persisted. Labels distinguish them
from browser-only chat artifacts. Chat classification/replies, local escalation,
agent progress, diagnostic previews, and sample guide dialogs remain simulations.
The separate chat ticket form explicitly writes to PostgreSQL. Existing local
escalations are not silently uploaded. Settings reset affects only local state.
Article helpful feedback is session-local and is not posted as an invented rating.
Weekly trends, AI performance, notifications, uptime and incident cards remain
explicit illustrative samples; actual time-series/AI/status APIs do not exist.

## Local setup and tests

Follow [frontend README](../frontend/README.md) for complete commands. Start local
PostgreSQL, apply Alembic, generate and ingest synthetic data, start FastAPI on
127.0.0.1:8000, and Next on 127.0.0.1:3000. `frontend/.env.example` documents the
server-only upstream origin. The PostgreSQL Compose service binds to 127.0.0.1:55433.
No paid credentials are required; download the pinned local model once.

The opt-in `tests/integration/test_frontend_stack.py` fixture uses an isolated
PostgreSQL schema, migrations, full synthetic ingestion and pgvector indexing,
real Uvicorn and production Next processes, and desktop/mobile Playwright tests.
SQL assertions independently verify both browser-created tickets were committed
and resolved. The fixture drops only its own test schema and terminates only its
own servers. Run it with `TEST_DATABASE_URL` and `RUN_FRONTEND_INTEGRATION=1` after
a frontend production build. Browser screenshots and failure traces are ignored.

Actual local verification (2026-12-01):

| Check | Result |
| --- | --- |
| TypeScript / ESLint / Prettier | Passed |
| Vitest unit/component tests | 22 passed |
| Backend pytest against PostgreSQL | 40 passed; opt-in browser test explicitly skipped in this invocation |
| Opt-in full-stack pytest | 1 passed, including SQL persistence assertions |
| Playwright desktop/mobile | All 20 passed in 27.5 seconds |
| Production build | Passed with `npm run build -- --webpack` |
| Ruff lint / format and Git whitespace | Passed |
| High-confidence secret-pattern scan | No matches across 104 nonignored source files |
| Backend, migrations, agent/MCP/workflow code | Unchanged from origin/main |

The default Turbopack build failed on this machine with `Operation not permitted`
while binding its local compilation socket, including an escalated retry. The
supported webpack build passed; the full-stack tests used that production output.
This environment limitation remains documented rather than reported as a default
build success. Screenshots were inspected for the loaded desktop Overview and
mobile ticket list. Browser cases also checked navigation, no page overflow down
to 320px, and absence of runtime/console errors on normal page loads.

Earlier browser runs exposed an origin-check hostname-normalization bug, fixed in
the adapter with a regression test, and outdated demo/selectors in the browser
suite. The final full-stack run passed after those fixes. The 40 backend tests
ran against PostgreSQL, including migration, ingestion, pgvector and retrieval
checks; no SQLite substitute was used.

## Remaining integration work and team interfaces

- Intake developer: define authenticated conversation input, category/priority
  classification, session IDs and structured message/error events; do not trust
  the Settings identity as an employee ID.
- Knowledge developer: import `get_retriever().search(query, top_k, category)` or
  use the semantic HTTP endpoint; preserve source references and distinguish
  retrieved passages from generated answers. The 384-dimension pinned model stays
  consistent across ingestion and retrieval.
- Workflow developer: define approved action previews, explicit authorization,
  execution/result/error contracts and audit events before replacing simulated
  workflow cards. No real reset or MCP action is currently invoked.
- Escalation developer: define orchestration-to-ticket context, real notification
  acknowledgments, ownership and retry semantics; ticket creation/status alone is
  not confirmed human handoff.
- Frontend/backend owners: add identity/authorization before real company data,
  idempotent writes, conflict handling for concurrent edits, time-series dashboard
  metrics and real service monitoring. Add streaming chat only after teammate APIs
  are agreed. Existing typed DTOs and adapter can be extended without changing UI
  layout or direct browser database access.
