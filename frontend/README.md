# Resolve frontend

Next.js App Router, React, TypeScript, Tailwind CSS, and Lucide. Dashboard counts,
tickets, approved knowledge documents, semantic retrieval, and stored logs use the
real FastAPI/PostgreSQL backend. There is no automatic mock fallback.

## Local startup

Use Python 3.11+, Node 22+ and Docker Compose. From the repository root, prepare
PostgreSQL and the pinned local embedding model once:

```sh
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -e '.[dev,rag]'
cp -n .env.example .env
docker compose -f compose.backend.yaml up -d
alembic upgrade head
python -m scripts.generate_data
python -m scripts.ingest
uvicorn backend.main:app --host 127.0.0.1 --port 8000 --reload
```

Preserve existing environment files; edit configuration instead of overwriting.
In another terminal:

```sh
cd frontend
npm ci
cp -n .env.example .env.local
npm run dev
```

Open <http://127.0.0.1:3000>. `FASTAPI_BASE_URL` defaults to
`http://127.0.0.1:8000`; it is a **server-only origin**, without a path or credentials.
Restart Next after changing it. Do not use a `NEXT_PUBLIC_` database/API secret.
The browser requests `/api/resolve/*` on its own origin. Next forwards supported
methods to FastAPI `/api/*`, so browser CORS changes are unnecessary. FastAPI's
existing CORS settings still apply to clients that connect directly.

Both servers bind to loopback. This is an unauthenticated local capstone environment,
not a public deployment. The backend uses a configured fictional demo user; the
Settings profile does not establish identity. No IT notifications are sent.

## Connected pages

| Page      | PostgreSQL-backed behavior                                                                                                         |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Overview  | Actual global counts, four recent tickets, JSON export of those four records, common categories within those records               |
| Tickets   | Server filtering, 20-row pagination, deep-linked detail reads, server-generated IDs, creation, field/status updates, event history |
| Knowledge | Approved articles, text/category filters, 12-row pagination, article deep links, semantic search with top-three source passages    |
| Status    | Separate 10-row stored-log table with service/severity filters and refresh; service-health cards remain simulated                  |

A successful create/update is committed by FastAPI before the UI refreshes. Browser
reloads and Settings resets do not delete database tickets. Existing browser-local
tickets are never silently uploaded. Network/database failures show an error with
retry; empty responses show an empty state. Forms retain input on failures and
disable duplicate submissions while saving. If a write times out, refresh tickets
before retrying: the backend does not yet support idempotency keys.

Semantic search returns evidence, **not an AI answer**. Source references are text
labels; cosine distance is labeled and lower means closer. The pinned
`sentence-transformers/all-MiniLM-L6-v2` model uses 384 dimensions. Its first download
requires internet; cached inference requires no paid API. See the root README.

## Connected support chat

`/chat` now sends messages to Noel’s `POST /api/support` through the server adapter.
Install the backend `agents` extra and run FastAPI with `RESOLVE_ENABLE_OPENAI=0`
for local retrieval without paid APIs. Responses show actual returned node traces,
source passages and distances, with separate labels for extracts, generated
answers and generation fallback. Tickets created through MCP are shown with a link; escalations remain pending;
manual ticket creation is available and does not imply a notification.

The endpoint is stateless. Each message sends only its own text (3–1000 characters).
History/feedback stay on the current page and clear on reload/navigation. A backend
failure retains input for explicit retry without substituting a sample reply.
See [complete chat integration guide](../docs/chat-agent-integration.md).

## Explicitly simulated/local features

The explicitly selected `/chat?mode=demo` retains browser-only replies, four-agent
animation, troubleshooting previews, and demo escalation. These are not used by
default connected chat. Chat source buttons open illustrative
local guides; demo ticket buttons open local details. They do not enter the real
ticket list. Chat's separate “Prefer a ticket?” form explicitly saves to PostgreSQL.
Weekly charts, AI performance, activity notifications, and service-health cards
remain labeled illustrative. They are not database-derived measurements or live
monitoring. Settings and simulator chat feedback use localStorage; connected chat feedback is page-local; article helpful feedback
lasts for the current page session. Settings reset affects only local demo state.

## Structure

```text
src/app/api/resolve/[...path]/route.ts  # Small server-side allowlisted adapter
src/lib/api/adapter.ts                 # Fixed upstream, timeouts, safe transport errors
src/lib/api/client.ts                  # Same-origin request/error helpers
src/lib/api/types.ts                   # Real backend DTOs, pages, ticket view mapping
src/components/backend-provider.tsx   # Read lifecycle, invalidation, pagination/states
src/components/live-ticket-detail.tsx # Read/update/event history
src/components/system-logs.tsx        # Stored logs, separate from demo service health
src/components/demo-provider.tsx      # Isolated chat/preferences simulation
src/data/mock-data.ts                 # Demo-only guides, chat and illustrative widgets
src/app/{tickets,knowledge,status,...} # Pages preserving the Resolve design
```

## Verification

```sh
npm run typecheck
npm run lint
npm run format:check
npm test
npm run build
npm start
```

If your environment prevents Turbopack from opening its local compilation socket,
use the supported `npm run build -- --webpack` fallback. This produces a normal
production build, including the server Route Handler.

For full integration testing, install Chromium once (`npx playwright install chromium`),
then run from the repository root after building:

```sh
HF_HUB_OFFLINE=1 \
TEST_DATABASE_URL=postgresql+psycopg://resolve@127.0.0.1:55433/resolve \
RUN_FRONTEND_INTEGRATION=1 \
.venv/bin/python -m pytest tests/integration/test_frontend_stack.py -v -s
```

The fixture migrates and ingests an isolated `resolve_test_*` PostgreSQL schema,
starts real FastAPI and a production Next server on available loopback ports,
runs desktop/mobile Playwright cases, verifies created/resolved tickets independently
with SQL, stops its servers, and drops only its owned schema. It does not touch
public seed records or other worktrees. Without the opt-in flag it explicitly skips.
Screenshots are written to ignored `frontend/screenshots/`; failure traces are ignored.

`npm run test:e2e` alone starts Next on port 3110 against your configured backend.
It writes review tickets to that backend, so prefer the isolated pytest wrapper.
Do not target shared or production data. See [contracts](docs/api-contracts.md).
