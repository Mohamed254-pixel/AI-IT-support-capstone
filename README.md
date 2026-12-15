# Resolve — Multi-Agent AI IT Support Capstone

Resolve is a six-person university project for reporting IT problems, finding
company-documentation guidance, automating approved support tasks, and escalating
to human IT staff. The frontend now connects to the **backend, data engineering, and
retrieval foundation** through a server-side Next.js adapter. Task 1 now adds a four-node LangGraph support endpoint with retrieval-grounded
guidance and optional language-model generation. Santos’s stdio MCP ticket creation
is implemented. The backend validates support responses and verifies created tickets
in its own PostgreSQL database. The website chat calls this endpoint and displays its
returned trace, evidence and created tickets. Real authentication remains unfinished.
See [support integration](docs/backend-integration.md#support-orchestration-api).

For a separate VS Code demo, see [Create a GitHub issue through MCP](mcp_integration/README.md#github-issues-in-vs-code).
The website workflow continues to create only PostgreSQL tickets.

## Current architecture

```mermaid
flowchart LR
  UI[Next.js Resolve website] --> BFF[Next Route Handler /api/resolve]
  BFF --> API[FastAPI local demo API]
  API --> PG[(PostgreSQL + pgvector)]
  RAW[Original synthetic JSONL] --> VALIDATE[Validate / normalize / deduplicate]
  VALIDATE --> LOAD[Transactional SQLAlchemy ingestion]
  DOCS[Approved IT guides] --> CHUNKS[120-word overlapping chunks]
  CHUNKS --> MODEL[Pinned local MiniLM / 384 dimensions]
  MODEL --> LOAD
  LOAD --> PG
  API --> RETRIEVE[Cosine-distance retrieval — no generated answer]
  RETRIEVE --> PG
  API --> GRAPH[Noel: LangGraph support]
  GRAPH --> RETRIEVE
  GRAPH --> EXEC[Santos: WorkflowExecutor]
  EXEC --> MCP[MCP client / stdio server]
  MCP --> PG
```

PostgreSQL is the only data store. SQLAlchemy 2.x, Psycopg, and Alembic manage
structured records and migrations. pgvector stores and searches embeddings. The
local `sentence-transformers/all-MiniLM-L6-v2` model is pinned to revision
`1110a243fdf4706b3f48f1d95db1a4f5529b4d41` and produces **384-dimensional** vectors.
No paid API key is required. Retrieval returns evidence, not an AI-generated answer.

## Local setup

Requirements: Python 3.11+, Docker with Compose (or PostgreSQL 16+ with pgvector
installed), and internet for the initial dependency/model download. Model inference
runs on CPU. Run from the repository root:

```sh
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -e '.[dev,rag,agents]'
cp -n .env.example .env
# Preserve any existing .env and configure it instead of overwriting it.
docker compose -f compose.backend.yaml up -d
alembic upgrade head
python -m scripts.generate_data
python -m scripts.ingest
python -m scripts.evaluate_rag
RESOLVE_ENABLE_OPENAI=0 uvicorn backend.main:app --host 127.0.0.1 --port 8000 --reload
```

Local API: <http://127.0.0.1:8000>; interactive OpenAPI: `/docs`; liveness: `/health`.
The compose database binds only to `127.0.0.1:55433`. It uses a separate named volume
and trust authentication **only for fictional local data**. It has no password.
Do not expose it or the unauthenticated API publicly. For managed PostgreSQL,
configure `DATABASE_URL` through your environment and have an authorized database
administrator install `CREATE EXTENSION IF NOT EXISTS vector;` before migrations.
Do not commit real credentials. A separate least-privilege deployment setup is
future work.

The first ingestion downloads the pinned public model into ignored `data/models/`.
After caching, set `HF_HUB_OFFLINE=1` to use it without Hugging Face network access.
If you already have PostgreSQL running, configure the URL and apply the same
migrations; Docker is optional. No tables are created at API startup.

## Run the website

After starting FastAPI above, use a second terminal:

```sh
cd frontend
npm ci
cp -n .env.example .env.local
npm run dev
```

Open <http://127.0.0.1:3000>. The server-only `FASTAPI_BASE_URL` points to
`http://127.0.0.1:8000`. Database tickets persist across browser reloads; no
localStorage migration or mock fallback occurs. See [frontend setup and tests](frontend/README.md).

## API

| Method | Endpoint | Behavior |
| --- | --- | --- |
| GET | `/health` | API liveness; independent of database/model readiness |
| GET | `/api/tickets` | Paginated tickets; search/category/status/priority filters |
| GET | `/api/tickets/{id}` | Ticket details and ordered event history |
| POST | `/api/tickets` | Persist a fictional demo-user ticket and creation event |
| PATCH | `/api/tickets/{id}` | Update fields, reroute categories, record status changes |
| GET | `/api/knowledge` | Paginated approved documents, text/category filters |
| GET | `/api/knowledge/{id}` | Approved article with steps and source reference |
| POST | `/api/knowledge/search` | Semantic pgvector retrieval, optional category filter |
| GET | `/api/dashboard/metrics` | Actual counts from the local database |
| GET | `/api/logs` | Paginated synthetic logs with service/severity filters |
| POST | `/api/feedback` | Validated rating/outcome linked to a ticket or interaction |
| POST | `/api/support` | Validated LangGraph guidance/workflows; database-verified ticket receipt |

JSON uses camelCase. Lists return `{items,total,limit,offset}` with a maximum page
size of 100. Error envelopes omit raw submitted values and database details. The frontend uses these routes for tickets, metrics, knowledge retrieval and logs.
See [frontend local startup](frontend/README.md), [implemented contracts](frontend/docs/api-contracts.md),
and [integration guide](docs/frontend-backend-integration.md). Default chat uses the support API; service-health
indicators and the explicitly selected chat simulator remain simulated.

## Synthetic data and ingestion

`python -m scripts.generate_data` uses seed **254** and fixed timestamps to create:

- 20 fictional users with `example.com` addresses;
- 200 support tickets and 150 simulated logs;
- 18 original, approved IT guides;
- 25 retrieval evaluation scenarios with explicit relevance labels.

All records are labeled synthetic. Raw JSONL and a SHA-256 manifest go to
`data/raw/synthetic/`. Validated/normalized records and sanitized ingestion reports
are separate in `data/processed/synthetic/`. The generator and original guide text
are version-controlled; generated local artifacts, models, and databases are not.

The pipeline validates IDs, timestamps, required fields, categories, and foreign
references; normalizes common spelling/case differences; removes identical
duplicates; and reports conflicting duplicates without logging their content.
Ticket/log IDs are inserted only once, so reruns preserve API edits. Document
updates replace obsolete chunks in the same database transaction. Unapproved
documents are excluded and their old vectors removed. Audit records distinguish
successful, partial-validation, and failed/rolled-back runs. See [architecture](docs/backend-architecture.md).

## Tests and evaluation

```sh
# Unit and liveness tests; PostgreSQL tests explicitly skip without a test URL.
python -m pytest -q
# Full suite: creates/drops only uniquely named test schemas; no SQLite substitution.
TEST_DATABASE_URL=postgresql+psycopg://resolve@127.0.0.1:55433/resolve python -m pytest -q
ruff check .
ruff format --check .
alembic check
python -m scripts.evaluate_rag
```

The test role needs schema-creation privileges and pgvector installation privileges
(or an already installed extension). Full tests require the RAG extra/model cache.
A configured but unreachable test database fails rather than being reported as a
pass. Evaluation reports Recall@3 over retrieved chunks mapped to relevant document
IDs. It does not evaluate language-model answer correctness. Results and limitations
are in [verification](docs/backend-verification.md).

## Project ownership

| Developer | Responsibility | Modules |
| --- | --- | --- |
| 1 (repository owner) | Backend, database, data engineering, RAG | `backend/`, `scripts/`, `data/` |
| 2 | Four agents and LangGraph orchestration | `agents/` |
| 3 | Approved automation and MCP | `workflows/`, `mcp_integration/` |
| 4 | Employee/IT web interface | `frontend/` on PR #1 |
| 5 | Testing and performance evaluation | `tests/` |
| 6 | Documentation and architecture | `docs/` |

`backend/api/` owns HTTP contracts; `backend/db/` owns models/migrations;
`backend/data_engineering/` owns generation/validation/loading; `backend/rag/` owns
chunking, pinned local embeddings, retrieval, and evaluation. Teammates can import
the retriever directly without adding an HTTP dependency. See the
[implementation plan](docs/backend-implementation-plan.md). See [Task 1 agent setup and integration](agents/README.md).
Ticket creation runs through MCP; bounded MCP execution still requires its owner’s work.

Connected chat: [setup, contracts, simulation boundaries and tests](docs/chat-agent-integration.md).
