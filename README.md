# Multi-Agent AI System for IT Support

A university capstone project built by six developers. The goal is to let
employees report IT problems, receive answers grounded in company documentation,
automate basic support tasks, and escalate unresolved issues to human IT staff.

## Current scope

Task 1 provides the project layout, FastAPI liveness endpoint, environment-based
configuration, lazy SQLAlchemy database sessions, Alembic scaffolding, and a
health endpoint test. Agents, RAG, automation, MCP integration, ticket APIs, and
the frontend are planned; they are not implemented yet.

## Planned architecture

```text
Employee web interface
        |
    FastAPI backend ---- PostgreSQL (structured application data)
        |
  LangGraph orchestration
        |-- Intake agent
        |-- Knowledge agent ---- RAG / embeddings ---- ChromaDB
        |-- Workflow agent ----- IT workflows / MCP tools
        `-- Escalation agent --- Human IT support
```

Python 3.11+ is the shared runtime. FastAPI, SQLAlchemy, Psycopg, and Alembic form
the backend foundation. ChromaDB and LangGraph are optional dependency groups so
teammates can install the components needed for their work. The embedding/LLM
provider and frontend framework will be selected later.

## Team responsibilities

| Developer | Primary ownership | Directory |
| --- | --- | --- |
| 1 (repository owner) | Backend, RAG, database, initial project structure | `backend/`, `data/` |
| 2 | Four AI agents and LangGraph orchestration | `agents/` |
| 3 | Workflow automation and MCP integration | `workflows/`, `mcp/` |
| 4 | Employee and IT staff web interface | `frontend/` |
| 5 | Testing, evaluation, and performance metrics | `tests/` |
| 6 | Documentation, architecture, and setup guides | `docs/` |

## Project structure

```text
.
├── .env.example
├── .gitignore
├── README.md
├── alembic.ini
├── pyproject.toml
├── backend/
│   ├── __init__.py
│   ├── main.py
│   ├── core/
│   │   ├── __init__.py
│   │   └── config.py
│   └── db/
│       ├── __init__.py
│       ├── base.py
│       ├── session.py
│       └── migrations/
│           ├── env.py
│           ├── script.py.mako
│           └── versions/
│               └── .gitkeep
├── agents/README.md
├── workflows/README.md
├── mcp/README.md
├── frontend/README.md
├── data/README.md
├── tests/test_health.py
└── docs/development.md
```

## Local setup

From the repository root, use Python 3.11 or newer:

```sh
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -e '.[dev]'
cp .env.example .env
uvicorn backend.main:app --reload
```

On Windows, activate with `.venv\Scripts\Activate.ps1` in PowerShell.
Run all commands from the repository root so `.env` and Alembic configuration
resolve consistently. Actual environment variables override values in `.env`.

- API: <http://127.0.0.1:8000>
- Health: <http://127.0.0.1:8000/health> returns `{"status":"ok"}`.
- Interactive API documentation: <http://127.0.0.1:8000/docs>

`GET /health` checks API liveness only. Neither PostgreSQL nor an API key is
required to start the API or run the health test. The root `/` has no route yet.

### PostgreSQL

Install/start PostgreSQL separately and create a local role and database. For
example, using PostgreSQL command-line tools with a local administrator role:

```sh
createuser --pwprompt it_support_user
createdb --owner=it_support_user it_support
```

Replace `YOUR_DB_USER` and `YOUR_DB_PASSWORD` in your ignored `.env` with your local
credentials. URL-encode special characters in the password. `DATABASE_URL` uses
the `postgresql+psycopg://` driver. The fallback URL has no embedded credentials
and assumes local PostgreSQL authentication; normal development should configure
an explicit URL. No application tables are created in Task 1.

### Optional future components

```sh
python -m pip install -e '.[dev,rag,agents]'
```

This installs ChromaDB and LangGraph alongside the backend. These libraries are
not invoked yet. ChromaDB will use a local persistence directory when RAG is
implemented; the placeholder environment variable alone does not initialize it.
Model and API key placeholders are reserved for later implementation.

## Tests and code quality

```sh
python -m pytest
ruff check .
ruff format --check .
alembic history
alembic upgrade head --sql
```

The health test uses FastAPI's in-process test client and checks both the HTTP
status and JSON response. It needs no external services. See
[development conventions](docs/development.md) for database migrations and team
integration guidance.

## Shared Git foundation

`main` is the shared project foundation. Developers should create feature branches
from the published `main` and submit pull requests for review. Never commit `.env`,
real credentials, private support data, or local vector databases.
