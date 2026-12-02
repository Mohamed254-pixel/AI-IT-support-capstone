# Backend contract decisions (Task 3)

Reviewed `frontend/docs/api-contracts.md` directly from the published
`feature/frontend` Git branch before implementation. Frontend PR #1 is unchanged.

| Frontend proposal | Task 3 backend decision |
| --- | --- |
| `/api/v1` | `/api`, matching the Task 3 endpoint requirements |
| Arrays for ticket/knowledge lists | `{items, total, limit, offset}` pagination; unwrap `items` in a frontend adapter |
| camelCase fields | Preserve camelCase JSON; use snake_case Python/database attributes |
| Category/priority/status strings | Preserve `VPN`, `Wi-Fi`, `Password`, `Email`, `Software`, `Hardware`; `Low`, `Medium`, `High`, `Urgent`; `Open`, `In progress`, `Resolved`, `Escalated` |
| Client demo IDs/origin | Server-generated `IT-<UUID>` IDs; omit demo-only `origin`; data source explicitly synthetic/local-demo |
| Client demo user | Server-configured fictional demo user; never accept a client assertion of authenticated identity |
| Article `steps`, `readMinutes`, `updatedAt` | Preserve these fields, plus content/source metadata |
| Generated chat reply | `POST /api/knowledge/search` returns retrieved chunks with source references and labeled cosine distances; no generated answer or chat endpoint |
| `GET /status` | No fabricated live status endpoint; `GET /api/logs` exposes synthetic logs and dashboard counts derive from PostgreSQL |
| Chat feedback | `POST /api/feedback` references a ticket or caller-provided interaction reference; no chat system exists yet |
| Agent event stream/preferences/escalation API | Deferred to the responsible teammates; ticket status updates record real database events |
| Error envelope | `{error: {code, message, fields}}`; hide database internals and submitted sensitive values |

No authentication is implemented. The API is a local demo intended to bind to
127.0.0.1. CORS allows only configured local frontend origins and is not an access
control mechanism. Do not expose the API publicly or ingest real employee records.

PostgreSQL owns all structured records, knowledge documents, and document chunks.
The pgvector extension stores 384-dimensional sentence-transformers embeddings
and performs cosine-distance retrieval. Knowledge metadata and vector updates
commit together in one database transaction. No separate vector database is used.
The Knowledge Agent will import the retriever and connect generation later.
