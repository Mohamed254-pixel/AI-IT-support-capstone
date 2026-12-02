> Phase 4 update: the supported data flows in this planning document are now implemented.
> See [implementation and verification](frontend-backend-integration.md) for the current status.
> The original planning analysis below is preserved as context.

# Resolve frontend/backend integration plan

Status: documentation only. No HTTP adapter, API proxy, agent, MCP tool, or UI data
replacement is implemented by this plan. This file is a local review draft; it
has not been committed or pushed.

Local workspace note: after checkout, Next.js regenerated `frontend/next-env.d.ts`
to reference `.next/dev/types/` rather than `.next/types/`. That generated change
is preserved uncommitted and was not included in the squash merge. No application
integration code was changed.

## Stable baseline and verification

Frontend PR #1 was squash-merged after verification against backend PR #2.
GitHub and local `main` are at **e97f8ed8e3734cd3fadb5bdcf942f7cc1c256776**.
The final tree exactly matches the combined snapshot tested before merging.
The backend subtree is byte-identical to merged backend PR #2; its PostgreSQL,
pgvector, migrations, pinned local embeddings, and ingestion pipeline are preserved.
There were no merge conflicts or application-code fixes required.

| Check on the combined snapshot | Actual result |
| --- | --- |
| Frontend lockfile installation | `npm ci` succeeded |
| TypeScript | Passed |
| ESLint / Prettier | Passed |
| Frontend unit/component tests | 13 passed |
| Production build | Default Next.js 16.4.6 Turbopack build passed |
| Desktop/mobile browser checks | 16 passed on isolated review port 3107 |
| Backend regression tests | 40 passed against real PostgreSQL + pgvector, no integration skips |
| Backend Ruff lint / formatting | Passed |
| Secrets/generated-file/dependency audit | 36 frontend-only files reviewed; no credentials or generated artifacts; four runtime dependencies are used |
| GitHub mergeability/checks | Clean and mergeable; no required or reported GitHub CI checks configured |

Port 3000 was occupied during browser QA. The existing process was not stopped;
only an external temporary review configuration used port 3107. Repository test
configuration was unchanged. The existing ESLint 9 installation deprecation warning
remains documented in `frontend/README.md`; upgrading requires compatible Next.js
transitive plugins. The tests validate the two components side by side, not a real
frontend-to-backend integration that has not yet been implemented.

## Authoritative interfaces

Inspect `backend/api/routes.py`, `backend/schemas.py`, `backend/domain.py`, and
FastAPI `/openapi.json` as the implemented API. `frontend/docs/api-contracts.md`
is the original proposal, not the current backend specification; its statement
that only `/health` exists is now historical. The backend integration guide is
`docs/backend-integration.md`.

The actual backend base URL is `http://127.0.0.1:8000/api`:

| Method | Path relative to the base | Implemented behavior |
| --- | --- | --- |
| GET | `/tickets` | Search/filter/page by q, status, category, priority, limit, offset |
| GET | `/tickets/{id}` | Ticket and ordered event history |
| POST | `/tickets` | Create a ticket for the configured fictional demo user |
| PATCH | `/tickets/{id}` | Nonempty field updates; status events and category-based routing |
| GET | `/knowledge` | Approved guides; q/category filtering and pagination |
| GET | `/knowledge/{id}` | Approved article detail |
| POST | `/knowledge/search` | Semantic retrieval with source metadata and cosine distances |
| GET | `/dashboard/metrics` | Counts measured from PostgreSQL |
| GET | `/logs` | Paginated synthetic logs; service/severity filtering |
| POST | `/feedback` | Rating and outcome linked to a ticket or interaction reference |

`GET http://127.0.0.1:8000/health` is outside `/api` and checks API liveness only.
It is not database, model, network, VPN, email, or authentication readiness.

## Compatibility decisions needed before writing integration code

| Topic | Frontend today | Backend today | Required decision/change |
| --- | --- | --- | --- |
| URL prefix | Proposed `/api/v1`, no real requests | `/api` | Keep backend routes; map them through the future adapter |
| Lists | `Ticket[]`, `Article[]` | `{items,total,limit,offset}` | Add typed page DTOs and server pagination; never count a 20-row page as the entire dataset |
| Filters | Client-side functions; `All statuses`/`All categories` sentinels | Explicit enum filters; q max 200; limit 1–100 | Omit sentinels, reset offset when filters change, URL-encode parameters |
| JSON/enums | camelCase; category/priority/status strings | Same camelCase and enum vocabulary | Reuse exact enum values; no status renaming needed |
| Ticket IDs | Local sequential `IT-1049` | Server `IT-<UUID>`; generated records use `IT-SYN-*` | Treat IDs as opaque; do not reuse client ID arithmetic |
| Ticket provenance | Required `origin: sample | demo` | `synthetic`, `userId`, `updatedAt`; no `origin` | Separate transport DTOs from view/source metadata; do not label persisted records as browser mocks |
| Creation | Local state, max 120 title / 2000 description | Title 3–120, description 5–5000; team/user/status derived server-side | Send only title/description/category/priority; use the 201 response as authoritative |
| Updates | No real update client method or event UI | PATCH and `TicketDetail.events` | Add explicit typed update/detail methods and states; retain backend event history |
| Article shape | Six mock articles, IDs such as `kb-vpn` | Eighteen synthetic guides, IDs such as `kb-vpn-disconnect`; extra content/source/approval fields | Use server document IDs; adapt date/timestamp display without losing UTC semantics |
| Knowledge search | Local substring search / canned chat replies | Separate GET text filter and POST vector retrieval | Keep text filtering distinct from semantic search; render retrieval as evidence, not an answer |
| Semantic response | `ChatReply` with content/steps/sources/workflow and `simulated: true` | `{results,retrievalOnly:true,embeddingModel}` | Define retrieval DTOs; do not cast them to `ChatReply` or fabricate steps/actions |
| Sources | Mock article IDs | chunkId/documentId/title/text/sourceReference/category/distance/distanceMetric | Link documentId to article detail; show synthetic provenance as a label; cosine distance is not confidence |
| Feedback | Local resolved/help or article helpful flag | Rating integer 1–5 plus `resolutionOutcome: Resolved | Needs help` and ticketId/interactionRef | Collect a rating and valid reference before submitting; do not invent ratings or chat message IDs |
| Escalation | Local create helper directly marks a mock ticket escalated | POST creates Open; PATCH can change to Escalated | A future two-request flow is non-atomic; handle partial success. A status update does not notify human IT staff |
| User identity | Browser settings profile `Alex Morgan` | Server-configured fictional DEMO_USER_ID; no auth | Never trust settings email/name as authenticated identity; real user/session APIs remain missing |
| Service status | Five fictional service indicators and uptime bars | Logs and liveness only; no `/status` | Keep clearly labeled demo/unavailable status; do not infer uptime or operational state from logs or `/health` |
| Chat/preferences/events | Proposed APIs in frontend documentation | Not implemented | Keep their demos explicit until team-owned services exist |
| Metrics typing | No metrics method in `SupportApi` | JSON counts; no explicit Pydantic response model in OpenAPI | Agree on a metrics DTO and add backend schema typing in a later integration PR |

Other currently missing client methods include ticket detail/update, pagination,
dashboard metrics, semantic search, logs, and persisted feedback. Generate DTOs
from OpenAPI where possible, but remember TypeScript types alone do not validate
runtime JSON. Validate at the boundary and reject unexpected responses.

## Remaining mock dependencies by screen

| Screen/component | Current source and behavior | Connected-mode treatment |
| --- | --- | --- |
| Overview `/` | `DemoProvider.tickets`; static `activity`/`weeklyTrend`; hardcoded 84%, 2.4 seconds, and 4.8/5; browser JSON export | Replace available counts with PostgreSQL metrics. Trends, AI metrics, global activity, and category aggregates need agreed endpoints/instrumentation; do not manufacture them |
| Tickets `/tickets` | Seeded ten tickets, local filters/creation/detail; `createDemoTicket` and localStorage | Server lists/details/create/PATCH; derive totals from pagination metadata. Never merge local demo tickets into API records |
| Knowledge `/knowledge` | Six in-memory articles, local q/category filtering, local helpful feedback | Server lists/details; separate optional semantic evidence search; helpful-to-rating mapping requires product agreement |
| AI Support `/chat` | `generateReply` keyword matching, fixed guide steps/source IDs, timer-based stages, local feedback/escalation and diagnostic preview | Keep demo isolated. A retrieval-only mode may show evidence; real chat, workflow execution, and live agent events remain team work |
| Agent panel | Timer-driven status and boolean completed/escalated flags | Continue labeling simulated until actual server events exist; never use timers as evidence of agent execution |
| System status `/status` | Static services, fabricated incident/history, refresh toast | Do not convert synthetic error logs into health status. Future monitoring contract required |
| Settings `/settings` | Local profile/preferences; browser demo reset | Preferences can remain local and be labeled so. Reset must never delete database records; no real authentication implied |
| Shell/notifications | Static activity and demo user/workspace | Keep demo labeling or disable unavailable live features; ticket events are not yet a workspace notification feed |
| System logs | No dedicated frontend log screen | Plan a read-only paginated view for `/api/logs`; do not confuse diagnostic logs with ticket status history |

`frontend/src/data/mock-data.ts`, `frontend/src/lib/demo-api.ts`, and
`frontend/src/components/demo-provider.tsx` own most mock behavior. Browser storage
uses `resolve-capstone-demo-v1`. `demoReadApi` is a mock helper, not a real HTTP
implementation of the full `SupportApi`. No current frontend data path calls FastAPI.

## Recommended connection architecture

Use a small Next.js server-side adapter with explicit same-origin Route Handlers
for interactive requests, backed by a fixed server-only `FASTAPI_BASE_URL`.
This is the recommended project design, not a feature already present. Next.js
supports custom HTTP [Route Handlers](https://nextjs.org/docs/app/api-reference/file-conventions/route).

```mermaid
flowchart LR
    B[Browser components] --> N[Planned Next.js /api/resolve adapter]
    N --> F[Existing FastAPI /api]
    F --> P[(Existing PostgreSQL + pgvector)]
    A[Future LangGraph agents] -. server-side interfaces .-> F
    A -. retrieval interface .-> P
```

- Keep SQL, database URLs, embedding models, provider keys, and tool credentials
  out of browser bundles. Next.js must not query PostgreSQL directly.
- Configure the FastAPI origin on the server; never accept a client-supplied proxy
  URL. Allowlist paths/methods and forward validated query/body fields only.
- Preserve relevant upstream HTTP statuses and safe error envelopes; do not return
  an HTTP 200 containing a hidden failure. Avoid forwarding arbitrary cookies or
  authorization headers before identity/security contracts exist.
- Use explicit `cache: no-store` for mutable ticket/user/metrics reads, request
  timeouts and cancellation, and consistent transport errors. Next.js documents
  these [server fetch cache options](https://nextjs.org/docs/app/api-reference/functions/fetch).
- Shared Server Component reads can call the server adapter directly; do not make
  the Next.js server call its own public HTTP proxy unnecessarily.
- Keep explicit demo and API stores separate. API/network failures must never
  silently fall back to fake tickets, fake success, or fake operational indicators.
- Label API records as persisted **synthetic** data, distinct from browser-local
  simulation. Do not auto-upload old localStorage demo tickets or chat history.
- A proxy improves configuration/isolation but does not add authentication. Both
  applications remain local-only until real authorization and identity exist.

Direct browser-to-FastAPI fetch is acceptable for an explicitly local first
experiment using the configured CORS allowlist, but exposes the API origin and
spreads transport policy across the UI. The small same-origin adapter is preferred
for the team. Do not introduce a second Node database or duplicate backend logic.

## Ordered implementation work (future PRs)

1. **Contract and adapter foundation — backend + frontend owners.** Agree on DTOs,
   metrics schema, page types, mode/provenance labels, safe error mapping, and a
   fixed server-only origin. Generate/check types, then add runtime validation and
   contract tests. Keep the mock path explicit for standalone demos/tests.
2. **Dashboard and ticket reads.** Add counts, paginated ticket list/detail, q/status/
   category/priority filtering, and stable ordering. The overview's current Open
   card includes in-progress tickets, while the API reports them separately; either
   relabel or sum `openTickets + inProgressTickets`. Never derive whole-system
   counts from a single page. Hide uninstrumented AI charts/trends rather than
   substituting invented real values. Accurate resolved-over-time charts need
   status-event aggregation; `updatedAt` is not a reliable resolution timestamp.
3. **Ticket creation and updates.** Use server-returned ID/team/status/user/events,
   disable duplicate submissions, retain input on validation errors, and refresh
   lists/counts only after acknowledgement. PATCH changes may be retried carefully;
   POST create has no idempotency-key contract, so do not automatically repeat it
   after a timeout with unknown server outcome. Define escalation handoff and
   idempotency with the agent/workflow owners before claiming human notification.
4. **Knowledge reads and semantic search.** Replace article mocks with paginated
   reads/details. Add separate semantic requests `{query,topK,category?}` and
   evidence cards using chunk/document/source metadata. Default topK is 3, maximum
   10; query length is 3–2000 characters and must also fit the model's token limit.
   Explain low cosine distance correctly. Group duplicate document hits visually
   without discarding evidence. Do not generate bot answers or live agent events.
5. **Logs and service-status boundaries.** Add a read-only log view with service/
   severity filters and paging. Keep service uptime/status explicitly simulated or
   unavailable until a monitoring endpoint with timestamps/provenance is designed.
   Synthetic logs are not evidence of real outages.
6. **Feedback, state handling, and integration tests.** Agree on rating/outcome
   collection and valid references. Add end-to-end tests that create/read/PATCH a
   ticket through Next.js and confirm persistence, then query approved knowledge
   through the real API. Retain separate deterministic demo tests. Validate that
   a stopped backend produces an error state rather than mock records.
7. **Agent handoff — agent/MCP owners.** Agree on the shared contracts below, then
   implement agent orchestration and approved automation in their own branches.

| State | Expected UI behavior in a future API mode |
| --- | --- |
| Initial loading | Skeleton/neutral placeholders, not fake counts or seeded tickets |
| Successful empty response | Distinguish no records from no filter matches; preserve controls |
| New filter/query | Reset offset; debounce search; cancel/ignore stale requests |
| 404 detail/source | Show not found or stale link; do not replace with a mock article |
| 422 | Show safe field errors; retain form data; suggest shortening oversized semantic queries |
| 409 | Explain the conflict and refetch; avoid pretending a write succeeded |
| Network/503 | Keep a visible retry/error state; do not mark health operational or load mocks |
| Write pending/unknown outcome | Disable duplicate submits; avoid blind POST retries; confirm server state |
| Refresh failure after prior success | Clearly mark old data as stale instead of presenting it as current |

## Interfaces for the four LangGraph agents

These are contract proposals only. No agents or MCP workflows are implemented.
Agree on a versioned shared state containing request/conversation IDs, a
server-resolved user reference, optional ticketId, original/normalized issue,
category/priority, clarification status, retrieved evidence, proposed actions,
consent/approval state, resolution outcome, and sanitized errors. Do not pass
passwords, MFA codes, database credentials, or unnecessary private records.

| Agent | Inputs | Outputs and existing integration points |
| --- | --- | --- |
| Intake | Issue text plus trusted server demo/user context | Validated category/priority, summary, clarification request if uncertain; reuse backend enums. Browser profile and keyword demo classifier are not trusted identity/classification |
| Knowledge | Normalized query, optional category, topK | Evidence from `get_retriever().search(...)` or `/api/knowledge/search`; preserve chunkId/documentId/title/text/source/distance plus pinned model metadata. LLM-generated answer and verified citations are a separate future output |
| Workflow | Approved action proposal, scoped user/device context, explicit per-action consent | Action ID, accepted/running/completed/failed state, safe result and audit reference. Define allowlisted MCP tools, authorization, timeout, rollback/failure handling; UI preferences are not execution consent |
| Escalation | Unresolved issue, sanitized context/evidence/actions, user and optional ticket reference | Create/update one persistent ticket, escalation event, assigned team, and an explicit handoff acknowledgement only when an actual human-support channel exists. Agree on deduplication/idempotency |

For the future agent panel, agree on events with `eventId`, `requestId`,
`conversationId`, optional `ticketId`, `agent` (Intake/Knowledge/Workflow/Escalation),
`state` (queued/running/completed/failed), timestamp, and safe summary. Specify
ordering, reconnect/resume, cancellation, and terminal errors before choosing an
SSE/WebSocket route. `/api/chat/messages`, conversation persistence, preference
APIs, escalation handoff, and an agent-event stream do not currently exist.

## Local startup today

For a fresh checkout, from the repository root (preserve an existing `.env`):

```sh
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -e '.[dev,rag]'
cp -n .env.example .env
docker compose -f compose.backend.yaml up -d
alembic upgrade head
python -m scripts.generate_data
python -m scripts.ingest
```

The compose service binds PostgreSQL + pgvector to `127.0.0.1:55433`; it uses trust
authentication for fictional local data only. Initial ingestion downloads the
pinned MiniLM model. Subsequent ingestion is idempotent. Do not run migration
downgrades or delete volumes to start the application.

Terminal A, from the repository root:

```sh
source .venv/bin/activate
uvicorn backend.main:app --host 127.0.0.1 --port 8000 --reload
```

Terminal B, from the repository root, using Node.js 22+:

```sh
cd frontend
npm ci
npm run dev
```

Backend docs: `http://127.0.0.1:8000/docs`; API: `http://127.0.0.1:8000/api`;
frontend: `http://127.0.0.1:3000`. Starting both does **not** connect them yet.
The frontend still shows its ten local tickets while PostgreSQL has its separate
200-ticket synthetic dataset. This expected difference is the first integration
task, not a reason to replace database data with mocks.

Port 3000 occupied? Use `npm run dev -- --port 3100` and leave unrelated processes
alone. For a future direct-browser API connection on that port, add its exact
origin to backend `CORS_ORIGINS`. Default allowed origins are localhost:3000 and
127.0.0.1:3000, with GET/POST/PATCH and no credentialed browser requests. A future
server-side adapter uses a proposed server-only `FASTAPI_BASE_URL`; no such adapter
or frontend environment setting is active today. Keep all services loopback-bound.

## Exit criteria and blockers

No merge blocker remains: both implementations are on stable `main` and match the
tested tree. Before claiming full-system integration, the team must complete typed
adapters, live-mode loading/empty/error states, server pagination, persisted ticket
mutations, source-backed retrieval UI, and cross-application persistence tests.
Chat generation, agent events, human handoff, status monitoring, and real identity
remain missing interfaces owned by their respective teammates. No public
deployment, authentication, agents, MCP workflows, or actual API wiring was added.
