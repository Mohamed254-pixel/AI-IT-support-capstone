# Resolve backend integration guide

Local API base: `http://127.0.0.1:8000/api`. Swagger/OpenAPI: `/docs` and
`/openapi.json`. See `backend-api-differences.md` for decisions against the frontend
original proposal. The implemented Next.js adapter is documented in
[frontend/backend integration](frontend-backend-integration.md).

## Authentication and CORS

This is a local synthetic-data demo without authentication or authorization.
`DEMO_MODE=true` enables the `/api` routes. Setting it false returns 503; it does
not enable production security. Ticket creation uses the configured fictional
`DEMO_USER_ID`, never a client-provided identity. Do not expose this API publicly.

`CORS_ORIGINS` is a JSON list, defaulting to `http://localhost:3000` and
`http://127.0.0.1:3000`. Only GET/POST/PATCH and Content-Type are allowed, without
credentialed browser requests. CORS is not access control. Configure real auth and
permissions before using actual employee/company data.

## Typed requests and responses

Pydantic schemas in `backend/schemas.py` generate the authoritative OpenAPI shapes.
JSON uses camelCase; Python attributes use snake_case. Extra request fields are
rejected. Categories: `VPN`, `Wi-Fi`, `Password`, `Email`, `Software`, `Hardware`.
Priorities: `Low`, `Medium`, `High`, `Urgent`. Ticket statuses: `Open`, `In progress`,
`Resolved`, `Escalated`.

### Tickets

```http
POST /api/tickets
Content-Type: application/json

{"title":"VPN disconnects","description":"Fictional connection drops during calls.","category":"VPN","priority":"High"}
```

Response 201 includes `id`, `userId`, input fields, `status`, `team`, `createdAt`,
`updatedAt`, `synthetic: true`, and `events`. IDs are `IT-<UUID>` strings, not
sequential frontend mock numbers. GET `/tickets/{id}` returns the same detail.

```http
PATCH /api/tickets/IT-<UUID>
Content-Type: application/json

{"status":"Escalated","priority":"Urgent"}
```

PATCH accepts any nonempty subset of title, description, category, priority, and
status. Null values and unrecognized fields are rejected. Category updates derive
the assigned team. A status change records previous/new status and event time.

`GET /tickets?q=vpn&status=Open&category=VPN&priority=High&limit=20&offset=0`
combines filters and returns `{items,total,limit,offset}`. Search covers ID, title,
and assigned team. Limit is 1–100; offset is nonnegative; default limit is 20.
Ordering is createdAt descending and ID as a stable tie-breaker.

### Knowledge and retrieval

`GET /knowledge?q=outlook&category=Email&limit=20&offset=0` lists approved articles.
`GET /knowledge/{id}` returns title/category/summary/content/steps/sourceReference/
readMinutes/updatedAt/approved/synthetic. Nonapproved articles return 404.

```http
POST /api/knowledge/search
Content-Type: application/json

{"query":"Why does my VPN keep disconnecting?","topK":3,"category":"VPN"}
```

Response 200:

```json
{
  "results": [{
    "chunkId": "kb-vpn-disconnect:0:<content-hash>",
    "documentId": "kb-vpn-disconnect",
    "title": "VPN connection keeps disconnecting",
    "text": "Retrieved document text...",
    "sourceReference": "synthetic://knowledge/kb-vpn-disconnect",
    "category": "VPN",
    "distance": 0.21,
    "distanceMetric": "cosine"
  }],
  "retrievalOnly": true,
  "embeddingModel": "sentence-transformers/all-MiniLM-L6-v2"
}
```

The distance above is illustrative, not a measured result. Empty indexes return an
empty results list. `topK` is 1–10, default 3. Query length is 3–2000 characters and
must fit the model's 256-token limit; excess tokens return 422. A document can have
multiple retrieved chunks. These results are not generated chat responses. Render
source references as labels or route article IDs to the knowledge view; the
`synthetic://` references are provenance identifiers, not external web links.

### Logs, metrics, feedback

- `GET /logs?service=VPN&severity=Error&limit=20&offset=0`: paginated synthetic logs.
  Severity is `Info`, `Warning`, or `Error`.
- `GET /dashboard/metrics`: total/open/in-progress/resolved/escalated ticket counts,
  approved knowledge count, log count, `dataScope: local-demo`, and
  `measuredFromDatabase: true`. Open and in-progress are separate; a frontend
  awaiting-resolution widget can add them. No fabricated AI performance metrics.
- `POST /feedback`: `{ticketId?,interactionRef?,rating,resolutionOutcome}`; at least
  one reference is required; rating is an integer 1–5; outcome is `Resolved` or
  `Needs help`. Returns 201 with an ID and timestamp. Unknown ticket IDs return 404.

### Error handling

```json
{"error":{"code":"VALIDATION_ERROR","message":"Request validation failed","fields":{"body.category":"enum"}}}
```

422 covers invalid requests/model input limits, 404 missing resources, 409 database
constraint conflicts, and 503 database/model availability or disabled demo mode.
Errors do not echo submitted values, connection URLs, provider errors, or raw SQL.
`GET /health` remains API liveness only and works without PostgreSQL/model access.
Do not use it as dependency readiness evidence.

## Knowledge Agent Python interface

```python
from backend.domain import Category
from backend.rag.retriever import get_retriever

hits = get_retriever().search("Why does my VPN keep disconnecting?", top_k=3, category=Category.VPN)
for hit in hits:
    print(hit.document_id, hit.title, hit.text, hit.source_reference, hit.distance)
```

Install `.[rag]`, migrate and ingest first. The retriever manages a read session;
it does not hold a global writable session. `KnowledgeRetriever(engine)` accepts
an explicitly configured PostgreSQL engine for isolated tests or team integration.
Noel’s Knowledge node already consumes these hits and returns extracts by default; it must not
rename retrieval output as an AI answer or invent source citations.

The implemented frontend adapter changes the prefix, unwraps paginated `items`,
handles UUID-style IDs and real events, and displays loading/error states.
The browser accesses same-origin `/api/resolve/*`; Next uses server-only
`FASTAPI_BASE_URL` to reach this API. The shared frontend’s agent chat connection, live service monitoring, server-side
preferences, authentication, and agent SSE remain unfinished. Backend support
orchestration is implemented as described below.

## Support orchestration API

`POST /api/support` belongs to the backend boundary around Noel’s graph and Santos’s
MCP executor. OpenAPI `/openapi.json` includes the validated `SupportReply`, typed
handoff models, and `CreatedTicketResult`. The backend does not rewrite intent text,
execute a second ticket write, replace real results with simulations, or change
agent/MCP implementations.

Request:

```json
{"message":"My VPN keeps disconnecting."}
```

The trimmed message is 3–1000 characters; extra fields are rejected with 422.
The endpoint is stateless: no `conversationId` or prior messages are accepted.

### Response fields and outcomes

Common fields: `category`, `priority`, `intent`, `trace`, `sources`, `answer`,
`outcome`, `reason`, `handoff`, `mode`, and `ticket`. Top-level and REST ticket/source
fields use camelCase. Nested MCP receipt keys retain Santos’s actual snake_case
contract (`requires_authorization`, `result.ticket_id`).

| Outcome | Returned evidence/action | Ticket field |
| --- | --- | --- |
| `guidance` | Source passages and `extractive`, `generated`, or `extractive_fallback` mode | null |
| `workflow_executed` | `Intake → Workflow → MCP`; typed receipt with `executed:true` | Database-verified `TicketDetail` |
| `workflow_blocked` | Unexecuted handoff with action and reason | null |
| `workflow_pending` | Executor unavailable; unexecuted authorization-required handoff | null |
| `escalation_pending` | Human review recommended; no notification or persistence confirmed | null |

Each source retains `chunkId`, `documentId`, title, text, category, `sourceReference`,
cosine `distance` and `distanceMetric`. Distances must be finite, 0–2, and are not
confidence percentages. Retrieved evidence is not labeled generated unless the
agent explicitly returns `mode: generated`. Optional paid generation is disabled
in verification with `RESOLVE_ENABLE_OPENAI=0`.

An executed workflow contains both the original tool receipt and the authoritative
REST ticket:

```json
{
  "category": "VPN",
  "priority": "Medium",
  "intent": "workflow",
  "trace": ["Intake", "Workflow", "MCP"],
  "sources": [],
  "answer": "Support ticket IT-example was created successfully and assigned to Network Operations.",
  "outcome": "workflow_executed",
  "reason": null,
  "mode": null,
  "handoff": {
    "action": "create_ticket",
    "executed": true,
    "requires_authorization": false,
    "result": {
      "ticket_id": "IT-example",
      "title": "VPN: Create a ticket for my VPN.",
      "category": "VPN",
      "priority": "Medium",
      "status": "Open",
      "team": "Network Operations",
      "executed": true
    }
  },
  "ticket": {
    "id": "IT-example",
    "userId": "00000000-0000-0000-0000-000000000001",
    "title": "VPN: Create a ticket for my VPN.",
    "description": "Create a ticket for my VPN.",
    "category": "VPN",
    "priority": "Medium",
    "status": "Open",
    "team": "Network Operations",
    "createdAt": "2026-12-13T12:00:00Z",
    "updatedAt": "2026-12-13T12:00:00Z",
    "synthetic": true,
    "events": [{
      "id": "11111111-1111-4111-8111-111111111111",
      "ticketId": "IT-example",
      "previousStatus": null,
      "newStatus": "Open",
      "eventType": "created",
      "timestamp": "2026-12-13T12:00:00Z"
    }]
  }
}
```

The example IDs/timestamps are illustrative; actual IDs are server-generated.
Successful responses require a persisted `created` event. Use `ticket.id` for navigation and GET
`/api/tickets/{id}`. `requires_authorization:false` describes the existing local
allowlist policy; it is not proof of real user authentication or human notification.

### Safe error handling

All support-boundary failures use `{error:{code,message,fields}}`. No submitted
values, tool exception text, SQL, credentials or provider responses are echoed.

| HTTP | Code | Meaning |
| --- | --- | --- |
| 422 | `VALIDATION_ERROR` | Invalid request fields/length |
| 502 | `INVALID_SUPPORT_RESPONSE` | Malformed or contradictory graph/tool result |
| 502 | `WORKFLOW_DATABASE_MISMATCH` | MCP reported a ticket absent from the API database |
| 502 | `TICKET_HISTORY_INCOMPLETE` | Reported ticket has no stored creation event |
| 502 | `SUPPORT_EXECUTION_FAILED` | Graph/MCP execution raised an upstream failure |
| 503 | `AGENT_DEPENDENCIES_UNAVAILABLE` | Missing optional agent/MCP installation |
| 503 | `KNOWLEDGE_UNAVAILABLE` | Agent reported retrieval unavailable |
| 503 | `SUPPORT_DEPENDENCY_UNAVAILABLE` | Upstream connection/service failure |
| 503 | `TICKET_VERIFICATION_UNAVAILABLE` | Tool reported creation but API database could not be read |
| 504 | `SUPPORT_TIMEOUT` | Upstream raised a timeout; write outcome may be unknown |

Normal policy-blocked actions and genuine no-evidence/unknown-category escalation
remain HTTP 200 with explicit outcomes. PR #6 tool exceptions reported as a blocked
creation workflow are translated to 503, preserving unknown-write guidance. Infrastructure retrieval failure is not shown as
successful human handoff. Noel currently reports a generic retrieval-failure reason;
structured agent failure codes are a future contract improvement.

Do not automatically retry ticket-producing requests. MCP may have committed before
verification/transport failed. This API does not implement idempotency or undo writes
in another database. It maps raised timeouts but does not claim to cancel or impose
a deadline on Santos’s subprocess; bounded MCP execution remains his responsibility.

### One database across FastAPI and MCP

FastAPI reads environment variables before the root `.env`. Santos’s merged PR #6
now passes the parent environment to the MCP process and explicitly sets
`DATABASE_URL` from `get_settings().database_url`. This preserves the canonical
API database even when a working-directory dotenv points elsewhere. The real
regression test verifies creation in the API schema and zero writes to the
conflicting dotenv schema.

The backend's receipt visibility check remains a second guard against stale,
incorrect or future tool results; it cannot undo a write already committed
elsewhere. Start from the repository root so inherited working-directory behavior
is predictable. Keep secrets in ignored configuration. Fault-injection tests use
API database URLs whose search_path excludes public, so PR #6 forwards that same
restriction to MCP; missing test tables cannot fall back to existing records.
Santos still owns explicit execution deadlines, retry policy and any further MCP
client changes. His implementation is preserved in this branch; only the workflow executor’s
missing final newline is normalized to satisfy the repository formatter.

### Frontend handoff and ownership

- Shared `main` still does not allow `/api/resolve/support`; the frontend owner
  needs to add POST forwarding to FastAPI `/api/support`.
- `feature/chat-agent-integration` forwards the endpoint, but its parser predates
  PR #5 and rejects `workflow_executed`, `workflow_blocked`, `MCP`, and executed
  handoffs. It must consume this contract before integration is claimed complete.
- Render the verified ticket ID/link/status/history only on confirmed success.
  Display blocked/pending reasons, retrieval mode and actual completed trace.
- Preserve HTTP error codes/envelopes and avoid automatic retries after unknown writes.
- Noel owns recognition of “Create a support ticket for my VPN” and “My VPN still
  isn’t working. I need IT support.” Both currently take the knowledge path.
- Noel also owns persistent escalation. Recognized “VPN still not working” returns
  `escalation_pending`, no ticket and no notification.
- Santos’s PR #6 fixes database forwarding. He owns execution deadlines, retry
  policy and further MCP changes. The backend translates his reported tool outage
  into 503 with unknown-write guidance instead of asserting that no ticket exists.

### Local full-system startup

Use Python 3.11+, Node 22+, and PostgreSQL/pgvector. From the repository root,
install `.[dev,rag,agents]`, preserve/configure the root `.env`, start Compose,
apply migrations, and ingest synthetic data once (root README commands). If a
uv-created environment lacks pip, use
`uv pip install --python .venv/bin/python -e '.[dev,rag,agents]'`.

Then start FastAPI from that same root:

```sh
RESOLVE_ENABLE_OPENAI=0 .venv/bin/python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
```

In another terminal:

```sh
cd frontend
npm ci
npm run dev
```

`FASTAPI_BASE_URL` is server-only and defaults to `http://127.0.0.1:8000`. Same-origin
Next forwarding avoids browser CORS changes; direct API clients use `CORS_ORIGINS`.
`/health` is only liveness: verify real knowledge search and database reads as well.
Default shared-main chat is still simulated until the frontend-owned connection
is completed; use API `/docs` to exercise real support in the meantime. The separate
chat worktree’s uncommitted startup helpers are preserved, not copied into this branch.
No public deployment or real authentication is included.
