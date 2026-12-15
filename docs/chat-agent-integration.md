# Connected chat and LangGraph

The default `/chat` page calls Noel’s merged `POST /api/support` graph through
Next.js `POST /api/resolve/support`. Existing dashboard, tickets, knowledge and
logs retain their FastAPI integration. No backend agent logic or database schema
is replaced by this change.

## Run locally without paid APIs

From the repository root, install `.[dev,rag,agents]` (the `llm` extra is unnecessary).
If the virtual environment was created using uv and has no pip, use
`uv pip install --python .venv/bin/python -e '.[dev,rag,agents]'`.
Then start the existing PostgreSQL service and prepare local data:

```sh
docker compose -f compose.backend.yaml up -d --wait
.venv/bin/alembic upgrade head
.venv/bin/python -m scripts.generate_data
.venv/bin/python -m scripts.ingest
RESOLVE_ENABLE_OPENAI=0 .venv/bin/python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
```

In another terminal, run `cd frontend`, `npm ci`, and `npm run dev`.
The server-only `FASTAPI_BASE_URL` defaults to `http://127.0.0.1:8000`.
Open http://127.0.0.1:3000/chat. Cache the pinned embedding model once during
ingestion before using `HF_HUB_OFFLINE=1`. No API key is needed.

This frontend never enables OpenAI or sends provider credentials. The backend’s
existing optional generation remains controlled by its administrator environment.
For no-paid-API operation, explicitly set `RESOLVE_ENABLE_OPENAI=0` in the FastAPI
process. Tests force this setting as well. Do not expose this unauthenticated
local capstone publicly or submit actual employee secrets.

## Actual contract

Request: `{ "message": "My VPN keeps disconnecting" }`. Messages are trimmed,
3–1000 characters. No conversation ID or earlier conversation is sent because the
endpoint is stateless. Visual history and local feedback stay on the current page;
leaving/reloading it clears them. The UI does not pretend the backend remembers
previous messages. Explicitly restate the issue when asking a follow-up.

Response fields:

- `category`, `priority`, `intent`: real graph classification, currently rule-based.
- `trace`: completed node names (`Intake`, `Knowledge`, `Workflow`, `MCP`, `Escalation`).
- `answer`: backend-provided text, rendered as text, never executable markup.
- `sources`: chunk/document IDs, titles, passages, source references, category,
  cosine distance and its metric. Links open actual knowledge document details.
- `outcome`: `guidance`, `workflow_executed`, `workflow_blocked`,
  `workflow_pending`, or `escalation_pending`.
- `reason`, `handoff`, `mode`: nullable backend context. A `workflow_executed`
  handoff has `executed:true` and a `result` holding the ticket ID, title,
  category, priority, status and team returned by the MCP tool.

The default `extractive` response uses the top approved article’s structured
instructions. Known long steps have concise wording. If fewer than three usable
steps exist, Resolve points to the guide instead of inventing instructions.
`generated` requires explicit opt-in. `extractive_fallback` uses the local path
if generation fails. Expand **Retrieved sources** for one link per article.
Raw passages and distances stay in the API response.

## Honest activity and pending actions

The endpoint is synchronous, with no streaming trace events. While a request is
pending, the UI says it is waiting; it does not animate invented node transitions.
Only nodes in the returned trace are marked completed. The most recent request
owns the panel, and failures clear its trace. Per-message traces stay with their
corresponding answers.

A ticket is shown as created only when the reply has the `MCP` trace step,
`executed:true` and a database-confirmed `ticket` whose `id` matches
`handoff.result.ticket_id`. The card uses the confirmed title, team, priority
and status. The chat links it to `/tickets?ticket=<id>` and
refreshes ticket counts. An Escalated ticket records a request for review without sending
a notification. Pending and blocked responses offer the manual ticket form. Feedback is local and does not change
ticket status.

Requests use the fixed server-side adapter, same-origin write checks, no-store
responses and a 60-second upstream timeout. The client allows 65 seconds including
transport overhead, aborts on navigation, disables duplicate requests, retains
failed input and offers explicit retry. It never falls back to simulated replies.

## Preserved simulator

`/chat?mode=demo` retains the previous browser-only chat, sample guide dialogs,
simulated diagnostics and local escalation records. It is separate from default
connected chat and reachable through the “Demo mode” link. A link returns to
connected support. Existing saved demo data is preserved and is not uploaded.
No simulator is activated automatically when a backend request fails.

## Verification and remaining work

Frontend tests cover response validation, source mapping, delayed replies,
returned traces, retry, duplicate prevention and pending handoffs. Playwright adds
real PostgreSQL/pgvector chat retrieval, workflow/escalation routing, source links,
manual-ticket boundaries and backend failure/retry on desktop and mobile, while
retaining the explicit simulator’s regression tests.

Run the existing isolated-schema full-stack harness after building the frontend:

```sh
HF_HUB_OFFLINE=1 RESOLVE_ENABLE_OPENAI=0 \
TEST_DATABASE_URL=postgresql+psycopg://resolve@127.0.0.1:55433/resolve \
RUN_FRONTEND_INTEGRATION=1 \
.venv/bin/python -m pytest tests/integration/test_frontend_stack.py -v -s
```

Ticket creation is the only automated action. Authorized account actions,
persistent chat sessions, streaming agent events, human notifications,
authentication and LLM quality evaluation are not included. A timed-out request
may still have created a ticket, so check Tickets before retrying.

## Actual local results — 2026-12-10

- TypeScript, ESLint and Prettier checks passed.
- Frontend unit/component suite: 35 passed.
- Backend and agent pytest against real PostgreSQL/pgvector: 61 passed. The opt-in
  browser wrapper was explicitly skipped in that invocation and then run separately.
- Full-stack wrapper: 1 passed, including independent SQL persistence assertions.
- Desktop/mobile Playwright: all 26 passed in 31.6 seconds, including six new
  connected-chat cases and preserved simulator/navigation/data regression cases.
- Production build passed using the existing supported `--webpack` workaround.
- Ruff lint/format and Git whitespace checks passed. High-confidence secret scan
  found no matches; environment files, virtual environments, downloaded models,
  screenshots, browser artifacts and build outputs remain ignored.
- Tests forced `RESOLVE_ENABLE_OPENAI=0`; no provider generation or paid API was used.
- Browser tests caught a mobile fixed-height toolbar overlap; the toolbar now grows
  with its controls. The complete suite passed after this fix. Desktop and mobile
  screenshots were visually inspected and remain in ignored `frontend/screenshots/`.

The full-stack fixture creates and removes only its own PostgreSQL schema and
stops its own FastAPI/Next processes. Backend/agent implementations, migrations,
frontend dependency manifests and existing worktrees were preserved. Work is on
`feature/chat-agent-integration`; no commit, push, merge or deployment was performed.
