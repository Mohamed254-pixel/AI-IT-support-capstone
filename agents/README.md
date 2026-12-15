# Task 1 — AI agents and LangGraph

Four nodes share a typed request state and conditionally route through LangGraph.
The Intake node uses deterministic rules, Knowledge uses the existing pgvector
retriever, and Workflow uses the approved MCP ticket executor. Escalation
for a recognized issue uses the same executor with escalated=True. Ordinary
tickets start Open. Human review tickets start Escalated with a creation event.
The API checks the saved record before returning a verified ticket.

## Setup

From the repository root, follow the main README to provision PostgreSQL,
apply migrations, generate synthetic data and ingest the vector index.
Install the agent extra alongside the existing dependencies:

    python -m pip install -e ".[dev,rag,agents]"
    python -m pytest tests/unit/test_agents.py -q
    python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000

Open http://127.0.0.1:8000/docs, expand POST /api/support, select Try it out,
and enter {"message":"My VPN keeps disconnecting"}.

Other messages:
- "Create a ticket for VPN" (workflow handoff)
- "I received a suspicious phishing email" (human escalation)
- "Help please" (unknown category, then escalation)

The API returns category, priority, intent, trace, sources, answer, outcome,
reason, handoff and mode (camelCase). A trace reflects executed graph nodes,
not an animation. Sources preserve text, IDs and cosine distances. The initial
distance cutoff of 0.55 is a heuristic to be calibrated by Task 4; it is not
a model confidence score. A genuine evidence miss can route a recognized issue
to escalation. A retrieval outage returns an error without creating a ticket.
Local answers use the top approved article’s troubleshooting steps.

## Optional generated answers

The default extractive mode does not require a paid API key. For actual
LLM-generated answers, install the extra:

    python -m pip install -e ".[dev,rag,agents,llm]"

Set environment variables in your shell (not in tracked files). On PowerShell:

    $env:RESOLVE_ENABLE_OPENAI="1"
    $env:RESOLVE_OPENAI_MODEL="<a model available to your API account>"
    $env:OPENAI_API_KEY="<your own API key>"

On macOS/Linux use export NAME=value instead. Restart the API. The generator
uses the OpenAI Responses API to select steps from the approved checklist.
New, duplicate or reordered instructions trigger local fallback. The request
uses no tools, bounded output and store=False. Only use fictional demo data; enabling generation sends
the query and evidence to an external provider and may incur charges. If the
provider fails, the response is labeled extractive_fallback. No provider call
was required for the unit tests. Generated content needs independent validation.

## Integration contract

    Intake -> Workflow -> MCP (Open)
    Intake -> Escalation -> Workflow -> MCP (Escalated)
    Intake -> Knowledge -> guidance, or Escalation -> Workflow -> MCP if no match

Try "Create a support ticket for my VPN" and "My VPN still isn't working.
I need IT support." These write synthetic tickets. No separate person is notified.
The graph does not update an existing ticket or retry an uncertain write.
References to existing tickets, missing categories, and detected opt-outs
prevent automatic creation. A retrieval outage remains an error. Rules cannot
cover every paraphrase. Repeating a fresh request can create another record.
Use fictional data only. No real password resets or log checks are authorized.

To test the ticket paths with the local Compose database running in PowerShell:

    $env:TEST_DATABASE_URL="postgresql+psycopg://resolve@127.0.0.1:55433/resolve"
    python -m pytest tests/integration/test_support_system.py -k "scenario_b or scenario_c or recognized or empty_index_routes" -v

Tests use disposable schemas and launch the real FastAPI and MCP processes.
