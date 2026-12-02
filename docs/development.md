# Development conventions

Work from the repository root with Python 3.11 or newer. Use a virtual environment
and install the project in editable mode. See the root README for commands.

## Shared foundation first

The repository was inspected before scaffolding: the working tree was clean,
the initial local commit contained no files, and the GitHub remote advertised no
branches. This worktree was already on `init-ai-it-support-3223d988`; another
worktree had `feature/backend-rag` checked out. The repository owner subsequently
authorized committing and publishing the reviewed foundation on `main`.

Use the published `main` as the shared base before starting new feature work.
Existing local feature branches should incorporate the shared foundation before
development continues. Coordinate changes through pull requests.

## Collaboration

- Keep feature changes within the owning module where possible.
- Coordinate shared dependencies, API contracts, configuration, and schema changes
  with the backend owner.
- Create a branch from the approved shared `main` for each feature; use pull
  requests for review.
- Run `python -m pytest`, `ruff check .`, and `ruff format --check .` before review.
- Keep credentials in environment variables or an ignored `.env`, never in code.
- Add sanitized `.env.example` entries when introducing new configuration.

## Database and migrations

Models inherit from `backend.db.base.Base`. Import new model modules in
`backend/db/migrations/env.py` before generating revisions. Routes can later use
`Depends(get_db)` from `backend.db.session` for a request-scoped SQLAlchemy session.
Application code must explicitly commit successful writes; session close rolls
back uncommitted work. Do not create tables at API startup.

Once PostgreSQL and models are ready, run:

```sh
alembic revision --autogenerate -m "describe schema change"
# Review the generated migration before applying it.
alembic upgrade head
```

Task 3 adds relational models and pgvector migrations. `alembic history` and
`alembic upgrade head --sql` run without a database; online migrations need a valid
PostgreSQL connection and the pgvector extension installed on the server. See the
backend architecture and integration guides for the current implementation.

## Future integration and metrics

Agree on request/response contracts and ticket ownership before connecting the
backend, agents, workflows, and frontend. Keep the HTTP layer separate from
orchestration and retrieval. Select an embedding/LLM provider with the team before
implementing RAG; the `.env.example` model/key values are reserved placeholders.

The testing and documentation owners should define reproducible datasets and
track retrieval quality, answer quality, end-to-end latency, workflow success,
and escalation rate when those features exist. Task 1 makes no AI performance
claims. `/health` is liveness only, not a dependency readiness check.
