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
Agent code can assemble prompts from hits and produce answers later; it must not
rename retrieval output as an AI answer or invent source citations.

The implemented frontend adapter changes the prefix, unwraps paginated `items`,
handles UUID-style IDs and real events, and displays loading/error states.
The browser accesses same-origin `/api/resolve/*`; Next uses server-only
`FASTAPI_BASE_URL` to reach this API. Chat, service
monitoring, preferences, authentication, and live agent SSE are not implemented.
