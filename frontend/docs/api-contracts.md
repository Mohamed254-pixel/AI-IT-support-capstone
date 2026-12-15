# Implemented frontend/backend contracts

The authoritative backend contract is [backend/schemas.py](../../backend/schemas.py)
and [the backend guide](../../docs/backend-integration.md). The earlier `/api/v1`
proposal is superseded. FastAPI has no version prefix: its routes start `/api`.
The frontend now calls the same-origin `/api/resolve` Next Route Handler, which
forwards an allowlisted route/method to that prefix. Server configuration is
`FASTAPI_BASE_URL`; no browser-supplied upstream URL is accepted.

| Browser endpoint                 | Method | Request                                                           | Response                                                                 |
| -------------------------------- | ------ | ----------------------------------------------------------------- | ------------------------------------------------------------------------ |
| `/api/resolve/dashboard/metrics` | GET    | None                                                              | Global counts plus `measuredFromDatabase:true`, `dataScope:"local-demo"` |
| `/api/resolve/tickets`           | GET    | `q,status,category,priority,limit,offset` query                   | `Page<TicketRecord>`                                                     |
| `/api/resolve/tickets/{id}`      | GET    | Opaque server ID                                                  | `TicketDetailRecord` including `events`                                  |
| `/api/resolve/tickets`           | POST   | `title,description,category,priority`                             | 201 `TicketDetailRecord`                                                 |
| `/api/resolve/tickets/{id}`      | PATCH  | Nonempty subset of title, description, category, priority, status | Updated `TicketDetailRecord`                                             |
| `/api/resolve/knowledge`         | GET    | `q,category,limit,offset`                                         | `Page<KnowledgeRecord>`                                                  |
| `/api/resolve/knowledge/{id}`    | GET    | Article ID                                                        | `KnowledgeRecord`                                                        |
| `/api/resolve/knowledge/search`  | POST   | `query,topK:3,category?`                                          | `SearchResult` with source passages and cosine distances                 |
| `/api/resolve/logs`              | GET    | `service,severity,limit,offset`                                   | `Page<SystemLog>`                                                        |
| `/api/resolve/feedback`          | POST   | `ticketId?`, `interactionRef?`, rating 1–5, resolutionOutcome     | 201 feedback; adapter supports this, current UI feedback stays local     |

Types live in `src/lib/api/types.ts`. `Page<T>` is `{items,total,limit,offset}`,
not a raw array. Global totals must not be inferred from one loaded page.
Ticket IDs are server-generated `IT-<UUID hex>` strings. Creation sends no user ID,
status, team, timestamps, origin, or synthetic flags. The backend assigns identity,
Open status, team and timestamps. PATCH excludes immutable fields. Ticket view
mapping adds `origin:"database"` only for presentation, never for writes.
`updatedAt` for tickets and articles is an ISO timestamp, not a date-only value.

Categories: VPN, Wi-Fi, Password, Email, Software, Hardware. Priorities: Low,
Medium, High, Urgent. Statuses: Open, In progress, Resolved, Escalated. The dashboard
Open widget adds Open and In progress counts; status tabs keep them separate.

Title: trimmed 3–120 characters; description: trimmed 5–5000. Server validation
is authoritative. Lists default to 20 and allow at most 100. Ticket table uses 20,
knowledge uses 12, logs use 10. Query changes reset offset to zero.

Semantic requests: query 3–2000 characters, at most 256 model tokens; topK 1–10.
Result: `{results, retrievalOnly:true, embeddingModel}`. Hits include `chunkId`,
`documentId`, title, text, category, `sourceReference`, distance and
`distanceMetric:"cosine"`. Source labels are provenance, not external links.
No percentage confidence or generated answer is inferred from distance.

Errors use `{error:{code,message,fields}}`, including field paths such as
`body.title`. Preserve 404/409/422/503 backend responses; adapter transport/config
failures use safe envelopes. Reads use `no-store`, abort obsolete client requests,
and expose retry. The adapter sets 10-second upstream timeouts (60 seconds for
semantic retrieval), rejects cross-origin writes, and forwards no cookies or
Authorization header. It is **not authentication**. There is no mock fallback.
No automatic retry of writes occurs because a timeout may follow a committed write.

Chat now uses `POST /api/resolve/support` → FastAPI `POST /api/support` with
`{message}`; the completed response includes category, priority, intent, trace,
sources, answer, outcome, reason, handoff and mode. See
[chat contract](../../docs/chat-agent-integration.md). The graph provides a final
trace, not streamed progress, and has no conversation memory.

Missing contracts, owned by future integration work: authenticated user identity,
persistent conversations, agent events/streaming, approved workflow actions, live service
monitoring, notifications, dashboard time series, and measured AI performance.
Legacy `SupportApi` in `lib/types.ts` remains a demo-era proposal, not the real
transport interface. It is not used to fetch persisted records.
