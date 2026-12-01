# Proposed frontend/backend API contracts

These are **proposals for team review**, not implemented endpoints. The FastAPI
foundation exposes only `GET /health`. This prototype makes no backend requests.
Domain types are in `src/lib/types.ts`, deterministic logic in `src/lib/demo-api.ts`,
and local mutations/persistence in `DemoProvider`.

## Conventions

- Proposed prefix: `/api/v1`; JSON with camelCase fields matching the TypeScript types.
- ISO 8601 UTC timestamps for `createdAt`; ISO dates for article `updatedAt`.
- Category: `VPN | Wi-Fi | Password | Email | Software | Hardware`.
- Priority: `Low | Medium | High | Urgent`.
- Ticket status: `Open | In progress | Resolved | Escalated`.
- Use server-generated IDs; local sequential IDs are a demo strategy.
- Agree on authentication/authorization before connecting data. The demo profile
  is not a trusted identity. Provider credentials must never reach the browser.

## Initial endpoints

| Method and path       | Request                                          | Response               | Typed mapping                                                        |
| --------------------- | ------------------------------------------------ | ---------------------- | -------------------------------------------------------------------- |
| `GET /tickets`        | Optional `q`, `status`, `category` query strings | `200 Ticket[]`         | `SupportApi.listTickets()` initially fetches all; UI filters locally |
| `GET /tickets/{id}`   | ID path parameter                                | `200 Ticket` or `404`  | `Ticket`                                                             |
| `POST /tickets`       | `CreateTicketRequest`                            | `201 Ticket`           | `SupportApi.createTicket()`                                          |
| `GET /knowledge`      | Optional `q` query string                        | `200 Article[]`        | `SupportApi.listArticles(query)`                                     |
| `GET /knowledge/{id}` | ID path parameter                                | `200 Article` or `404` | `Article`                                                            |
| `POST /chat/messages` | `ChatRequest`                                    | `200 ChatReply`        | `SupportApi.sendMessage()`                                           |
| `GET /status`         | No body                                          | `200 ServiceHealth[]`  | `SupportApi.getServices()`                                           |

Array responses match `SupportApi`. Agree on pagination and server filters before
scaling beyond the capstone demo.

### Create a ticket

Request:

```json
{
  "title": "VPN disconnects during calls",
  "description": "Connection drops every 10–15 minutes.",
  "category": "VPN",
  "priority": "High"
}
```

Response matching the current domain shape:

```json
{
  "id": "IT-1049",
  "title": "VPN disconnects during calls",
  "description": "Connection drops every 10–15 minutes.",
  "category": "VPN",
  "priority": "High",
  "status": "Open",
  "createdAt": "2026-12-01T12:00:00Z",
  "team": "Network Operations",
  "origin": "demo"
}
```

`origin: sample | demo` currently distinguishes prototype records. Agree on a
production value or remove this demo-only field during integration. The backend
must determine IDs, routing, timestamps, and status; never trust client identity.

### Chat

Request:

```json
{
  "conversationId": "conversation-123",
  "message": "My VPN keeps disconnecting"
}
```

Response matching the present mock interface:

```json
{
  "category": "VPN",
  "content": "Here are some troubleshooting steps to try.",
  "steps": [
    "Confirm internet connectivity.",
    "Reconnect to the approved gateway."
  ],
  "sources": ["kb-vpn"],
  "workflow": "Connection diagnostic",
  "simulated": true
}
```

Unknown issues may have null `category`/`workflow` and empty `steps`/`sources`.
Source IDs must refer to authorized articles. The real Knowledge Agent should
return retrieved evidence. Before live integration, widen `simulated: true` to
an agreed mode type, add server message IDs, and create conversations on the
server. Never label a mock response as a real agent result.

### Article

```json
{
  "id": "kb-vpn",
  "title": "Get your VPN connection back on track",
  "category": "VPN",
  "summary": "Fix common remote access issues.",
  "readMinutes": 4,
  "updatedAt": "2026-11-24",
  "steps": ["Confirm internet access.", "Reconnect to the approved gateway."]
}
```

### Service health

```json
{
  "id": "network",
  "name": "Network",
  "description": "Office connectivity & internet",
  "status": "Operational",
  "uptime": "99.99%",
  "history": ["ok", "incident", "ok"]
}
```

The prototype contains 30 illustrative history values per service. Live monitoring
needs a measurement window, timestamp, provenance, and unknown/unavailable status.

## Further contracts to agree

These operations are local today and remain outside `SupportApi` pending backend review:

| Proposed endpoint                   | Request                                                          | Response                                               |
| ----------------------------------- | ---------------------------------------------------------------- | ------------------------------------------------------ |
| `POST /chat/feedback`               | `{ "messageId": "msg-1", "feedback": "resolved" }` or `"help"`   | `200 { "recorded": true }`                             |
| `POST /chat/escalations`            | `{ "conversationId": "conversation-123", "messageId": "msg-1" }` | `201 Ticket`; server owns escalation status/context    |
| `GET /preferences`                  | User from authenticated server session                           | `200 Preferences`                                      |
| `PUT /preferences`                  | Editable `Preferences` fields                                    | `200 Preferences`                                      |
| `GET /chat/{conversationId}/events` | Server-sent event stream                                         | Events with `agent`, `state`, `messageId`, `timestamp` |

Agent names match `AgentName`: `Intake`, `Knowledge`, `Workflow`, `Escalation`.
Agree on queued/running/completed/failed states, reconnection, and idempotency.
Real workflow execution requires a separately reviewed contract for allowed
actions, authorization, consent, audit records, and failure handling. The current
diagnostic preview deliberately has no execution endpoint.

## Errors and replacement plan

Proposed error envelope:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "A title and description are required.",
    "fields": { "title": "Required" }
  }
}
```

Agree on `400/422` validation, `401/403` access control, `404` missing resources,
`409` conflicts, `429` limits, and `5xx` service errors. Do not expose provider
secrets or private document contents in errors.

1. Agree on schemas, enums, auth, pagination, persistence, and error formats.
2. Add a typed HTTP adapter implementing `SupportApi` and validate responses.
3. Replace direct dataset reads/provider mutations through one integration layer.
   Add loading, offline, retry, and error UI; retain mocks for demos/tests.
4. Replace timers with LangGraph events and sample article IDs with RAG citations.
5. Add backend-owned conversations, feedback, escalations, and preferences.
6. Add backend contract tests before enabling live mode.

This proposal implements no backend routes, database, RAG, agents, authentication,
or MCP tools.
