# Resolve — AI for IT Support

Resolve uses semantic search across 18 IT guides to suggest troubleshooting steps and saves unresolved requests as trackable PostgreSQL tickets.

![Resolve dashboard with database-backed ticket counts and illustrative activity charts](docs/assets/dashboard.png)

## Demo

In this 42-second recording, a user asks **“My VPN isn't working.”**, gets four steps, then asks **“Create a support ticket for my VPN.”** The same ticket ID and creation event appear after a page refresh.

![Resolve walkthrough from the dashboard to VPN guidance, MCP ticket creation and a refreshed ticket detail page](docs/assets/resolve-demo.gif)

<details>
<summary>View the walkthrough as still images</summary>

| 1. VPN guidance | 2. Ticket confirmation | 3. Ticket after refresh |
| --- | --- | --- |
| ![Four troubleshooting steps and expandable sources](docs/assets/vpn-support.png) | ![MCP confirmation with the assigned team and ticket ID](docs/assets/ticket-created.png) | ![Reloaded ticket showing the same ID and creation history](docs/assets/ticket-refreshed.png) |

</details>

Recorded locally with synthetic data. The browser adds 400 ms of network latency during the reload to make it visible. Ticket counts come from PostgreSQL. The dashboard’s activity and AI performance charts use illustrative data.

## Key features

- **Repeatable ingestion.** Validate, normalize and deduplicate JSONL records. Reruns preserve ticket edits and replace stale vectors when an approved guide changes.
- **Source-backed answers.** Semantic search finds relevant guides. The Knowledge agent turns the top guide’s instructions into three to five steps, with expandable source links. The default path runs locally without a paid API key.
- **Verified ticket creation.** The website confirms success only after FastAPI reads the saved ticket and its creation event from the same database used by the MCP tool.
- **Escalation with an audit trail.** A recognized unresolved issue can create an Escalated ticket for human review. The interface distinguishes saved tickets from pending recommendations.

## Technologies

| Area | Stack |
| --- | --- |
| Data pipeline and storage | Python, SQLAlchemy 2, Psycopg, Alembic, PostgreSQL, pgvector |
| Retrieval and orchestration | Sentence Transformers, MiniLM, LangGraph, Model Context Protocol (MCP) |
| API and web application | FastAPI, Pydantic, Next.js, React, TypeScript, Tailwind CSS |
| Verification and local infrastructure | pytest, Vitest, Playwright, Ruff, ESLint, Prettier, Docker Compose |

## System architecture

The website routes each message through **Intake**. **Knowledge** retrieves guidance, **Escalation** decides whether a recognized issue qualifies for review, and **Workflow** runs approved ticket requests. The dotted line shows FastAPI’s independent database check.

```mermaid
flowchart TB
    Web["Next.js · TypeScript<br/>/api/resolve/support"] --> API["FastAPI<br/>/api/support"]
    API -->|LangGraph| I[Intake]
    I -->|Question| K[Knowledge]
    I -->|Ticket request| W[Workflow]
    I -->|Unresolved| E[Escalation]
    K -->|No match| E
    E -->|Eligible for review| W
    K --> R["RAG · MiniLM<br/>Cosine search"]
    W --> T["MCP over stdio<br/>create_ticket"]
    R --> DB[("PostgreSQL + pgvector")]
    T -->|Save ticket and event| DB
    API -. Verify ticket .-> DB
    subgraph Index["Offline indexing"]
      A["Synthetic JSONL"] --> B["Validate and deduplicate"]
      B --> C["Chunk approved guides<br/>Embed with MiniLM"]
    end
    C --> DB
    subgraph External["Separate GitHub demo"]
      direction LR
      V["VS Code MCP client"] --> G["MCP over stdio<br/>create_github_issue"]
      G -->|HTTPS| GH["GitHub Issues"]
    end
    DB ~~~ External
    classDef app fill:#eaf1ff,stroke:#395acb,color:#102450
    classDef data fill:#e6f7f3,stroke:#198278,color:#104940
    classDef ext fill:#f5efff,stroke:#7451ae,color:#412669
    style Index fill:#f2faf8,stroke:#8abeb8,color:#104940
    style External fill:#faf7ff,stroke:#baa2da,color:#412669
    class Web,API,I,K,W,E app
    class DB,A,B,C,R data
    class V,G,GH ext
```

**Retrieval.** The indexing pipeline splits approved guides into 120-word chunks with a 24-word overlap. The local `sentence-transformers/all-MiniLM-L6-v2` model embeds both chunks and queries as 384-dimensional vectors. PostgreSQL ranks matches by cosine distance using pgvector. The search endpoint returns evidence. The chat endpoint uses that evidence to assemble guidance. Optional model-assisted step selection is documented in the [agent setup](agents/README.md#optional-generated-answers).

**Two MCP entry points.** The website calls `create_ticket` through the workflow executor and a stdio MCP client. A separate [VS Code demonstration](mcp_integration/README.md#github-issues-in-vs-code) calls `create_github_issue` on the same server using an authorized repository. Website tickets stay in PostgreSQL. GitHub credentials are optional and only needed for the external demo.

[Backend architecture](docs/backend-architecture.md) · [Support API](docs/backend-integration.md#support-orchestration-api) · [LangGraph agents](agents/README.md) · [Connected chat](docs/chat-agent-integration.md)

## My contributions

I’m **Mohamed Ibrahim**, the repository owner on this six-person university capstone. I focused on the Python backend, data engineering, retrieval and final integration.

| My work | Where to look |
| --- | --- |
| Built the FastAPI backend and defined request validation, pagination and error handling. | [API routes](backend/api/routes.py) and [schemas](backend/schemas.py) |
| Designed the PostgreSQL models, migrations and ticket event history. | [Database layer](backend/db/) |
| Built the synthetic data generator and transactional ingestion pipeline, including validation and ingestion audit records. | [Data engineering](backend/data_engineering/) and [scripts](scripts/) |
| Implemented embedding, pgvector search and document-level Recall@3 evaluation. | [Retrieval and evaluation](backend/rag/) |
| Integrated agent results with the backend and checked MCP receipts against persisted records. | [Support boundary](backend/api/agent_routes.py) and [integration tests](tests/integration/test_support_system.py) |
| Managed the GitHub repository, coordinated merges and ran final cross-stack checks. | [Browser integration harness](tests/integration/test_frontend_stack.py) and [verification notes](docs/backend-verification.md) |

My teammates led the [web interface](frontend/), [four-agent graph](agents/), [workflow automation](workflows/) and [MCP implementation](mcp_integration/), with dedicated roles for [testing and performance evaluation](tests/) and [documentation](docs/). We integrated those components into one working support flow.

## Verified results

The [PR #12 release](https://github.com/Mohamed254-pixel/AI-IT-support-capstone/pull/12) passed the following checks on synthetic data.

| Check | Recorded result | Coverage |
| --- | ---: | --- |
| Python / pytest | **146 passed** | API contracts, ingestion, PostgreSQL, retrieval, agents and MCP |
| Frontend / Vitest | **45 passed** | Component state, response parsing, feedback and recovery |
| Browser / Playwright | **28 passed** | 14 desktop and 14 mobile cases, including ticket and escalation persistence |
| Retrieval / Recall@3 | **1.00** | A relevant guide appeared in the top three chunks for all 25 synthetic questions across a corpus of 18 guides |

**Zero failures, skips or expected failures** were reported. One pytest integration test runs the Playwright suite, so the counts overlap and should not be added. TypeScript, ESLint, Prettier, Ruff and the Next.js production build also passed.

Recall@3 measures retrieval on this small labeled corpus. It does not measure answer correctness or performance on real employee requests. The automated suite mocked external GitHub writes and paid model responses. A separate live VS Code run created a synthetic GitHub issue.

## Local installation

Use Python 3.11+, Node.js 22+ and Docker Compose or PostgreSQL 16+ with pgvector.
The first run needs internet access to download dependencies and the pinned MiniLM model.
Inference runs on CPU. Use a fresh database for the synthetic demo.

### 1. Start the API and prepare the data

From the repository root in a macOS or Linux shell, run the following commands.
Keep existing environment files and adjust their settings if necessary.

```sh
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -e '.[dev,rag,agents]'
cp -n .env.example .env
# Preserve any existing .env and configure it instead of overwriting it.
docker compose -f compose.backend.yaml up -d --wait
alembic upgrade head
python -m scripts.generate_data
python -m scripts.ingest
python -m scripts.evaluate_rag
RESOLVE_ENABLE_OPENAI=0 uvicorn backend.main:app --host 127.0.0.1 --port 8000 --reload
```

The API runs at `http://127.0.0.1:8000`. Open `/docs` for interactive OpenAPI documentation.
Use `/health` for liveness and `/api/tickets` to check database access.
The Compose database binds only to `127.0.0.1:55433`. It uses a separate named volume
and trust authentication **only for fictional local data**. It has no password.
Do not expose it or the unauthenticated API publicly. For managed PostgreSQL,
configure `DATABASE_URL` through your environment and have an authorized database
administrator install `CREATE EXTENSION IF NOT EXISTS vector;` before migrations.
Do not commit real credentials. A separate least-privilege deployment setup is
future work.

The first ingestion downloads the pinned public model into ignored `data/models/`.
After caching, set `HF_HUB_OFFLINE=1` to use it without Hugging Face network access.
If you already have PostgreSQL running, configure the URL and apply the same
migrations. Docker is optional. No tables are created at API startup.

### 2. Start the website

Leave FastAPI running and open a second terminal at the repository root.

```sh
cd frontend
npm ci
cp -n .env.example .env.local
npm run dev
```

Open `http://127.0.0.1:3000/chat`. The server-only `FASTAPI_BASE_URL` points to
`http://127.0.0.1:8000`. Database tickets persist across reloads. The app leaves existing localStorage
records untouched and reports backend errors without switching to demo mode. See [frontend setup and tests](frontend/README.md).

### 3. Verify the local stack

Use the VPN prompts in the demo. Open **View ticket**, refresh the page and compare the ticket ID. The `/chat?mode=demo` simulator runs separately from connected chat.

<details>
<summary>API endpoints and response contracts</summary>

| Method | Endpoint | Behavior |
| --- | --- | --- |
| GET | `/health` | API liveness, independent of database/model readiness |
| GET | `/api/tickets` | Paginated tickets with search/category/status/priority filters |
| GET | `/api/tickets/{id}` | Ticket details and ordered event history |
| POST | `/api/tickets` | Persist a fictional demo-user ticket and creation event |
| PATCH | `/api/tickets/{id}` | Update fields, reroute categories, record status changes |
| GET | `/api/knowledge` | Paginated approved documents, text/category filters |
| GET | `/api/knowledge/{id}` | Approved article with steps and source reference |
| POST | `/api/knowledge/search` | Semantic pgvector retrieval, optional category filter |
| GET | `/api/dashboard/metrics` | Actual counts from the local database |
| GET | `/api/logs` | Paginated synthetic logs with service/severity filters |
| POST | `/api/feedback` | Validated rating/outcome linked to a ticket or interaction |
| POST | `/api/support` | Validated LangGraph guidance and workflows with database-verified ticket receipts |

JSON uses camelCase. Lists return `{items,total,limit,offset}` with a maximum page
size of 100. Error envelopes omit raw submitted values and database details. The frontend uses these routes for tickets, metrics, knowledge retrieval and logs.
See [frontend local startup](frontend/README.md), [implemented contracts](frontend/docs/api-contracts.md),
and [integration guide](docs/frontend-backend-integration.md). Default chat uses the support API. Service-health
indicators and the explicitly selected chat simulator remain simulated.

</details>

<details>
<summary>Synthetic data, ingestion and model configuration</summary>

`python -m scripts.generate_data` uses seed **254** and fixed timestamps to create the following dataset.

- 20 fictional users with `example.com` addresses
- 200 support tickets and 150 simulated logs
- 18 original, approved IT guides
- 25 retrieval evaluation scenarios with explicit relevance labels

All records are labeled synthetic. Raw JSONL and a SHA-256 manifest go to
`data/raw/synthetic/`. Validated/normalized records and sanitized ingestion reports
are separate in `data/processed/synthetic/`. The generator and original guide text
are version-controlled. Git ignores local datasets, models and databases.

The pipeline validates IDs, timestamps, required fields, categories, and foreign
references. It normalizes common spelling and case differences, removes identical
duplicates and reports conflicting duplicates without logging their content.
Ticket/log IDs are inserted only once, so reruns preserve API edits. Document
updates replace obsolete chunks in the same database transaction. Unapproved
documents are excluded and their old vectors removed. Audit records distinguish
successful, partial-validation, and failed/rolled-back runs. See [architecture](docs/backend-architecture.md).

The embedding model is pinned to revision `1110a243fdf4706b3f48f1d95db1a4f5529b4d41`. The retriever can also be [called directly from Python](backend/rag/retriever.py). See the [backend implementation plan](docs/backend-implementation-plan.md) for module boundaries.

</details>

<details>
<summary>Reproduce the automated checks</summary>

With the virtual environment active, run from the repository root. Use a disposable PostgreSQL database. The example uses the local Compose service.

```sh
ruff check .
ruff format --check .
alembic check
python -m scripts.evaluate_rag

# Without a test URL, database-dependent cases explicitly skip.
python -m pytest -q

# Prepare the browser tests with the production frontend.
cd frontend
npm test
npm run typecheck
npm run lint
npm run format:check
npm run build
npx playwright install chromium
cd ..

# Run the full suite, including the Playwright integration wrapper.
TEST_DATABASE_URL=postgresql+psycopg://resolve@127.0.0.1:55433/resolve \
RUN_FRONTEND_INTEGRATION=1 RESOLVE_ENABLE_OPENAI=0 python -m pytest -q -s
```

Database tests create and drop uniquely named schemas. The test role needs schema creation privileges and permission to install pgvector unless the extension already exists. Tests use PostgreSQL directly and fail if a configured database is unreachable. The RAG tests require the model cache and the `rag` extra.

</details>

## Limitations and next steps

- **Local demo security.** The application uses a fictional user. Add authentication, role-based access and least-privilege database credentials before any public deployment.
- **Human review.** An Escalated ticket records a request for review. Sending a notification and tracking acknowledgment are future work.
- **Reliability.** The API checks ticket receipts, but an interrupted write can leave the result uncertain. Check Tickets before retrying. Add MCP execution deadlines and idempotency keys.
- **Evaluation.** Intent routing uses rules, and the current corpus is synthetic. Broader phrasing tests, independently labeled questions and human review of answer quality would give a stronger measure of real-world performance.
