# Task 1 — AI agents and LangGraph

Four nodes share a typed request state and conditionally route through LangGraph.
The Intake node uses deterministic rules, Knowledge uses the existing pgvector
retriever, Workflow produces an approved-action handoff, and Escalation produces
a human-review handoff. Workflow and escalation do not execute tools or create
tickets; Task 2 owns that integration. The graph does not modify the frontend.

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
a model confidence score. No source or retrieval failure leads to escalation.

## Optional generated answers

The default extractive mode does not require a paid API key. For actual
LLM-generated answers, install the extra:

    python -m pip install -e ".[dev,rag,agents,llm]"

Set environment variables in your shell (not in tracked files). On PowerShell:

    $env:RESOLVE_ENABLE_OPENAI="1"
    $env:RESOLVE_OPENAI_MODEL="<a model available to your API account>"
    $env:OPENAI_API_KEY="<your own API key>"

On macOS/Linux use export NAME=value instead. Restart the API. The generator
uses the OpenAI Responses API with retrieved context, no tools, a bounded
output and store=False. Only use fictional demo data; enabling generation sends
the query and evidence to an external provider and may incur charges. If the
provider fails, the response is labeled extractive_fallback. No provider call
was required for the unit tests. Generated content needs independent validation.

## Integration contract

    Intake -> Knowledge -> guidance or Escalation
           -> Workflow -> workflow_pending
           -> Escalation -> escalation_pending

Task 2 should replace handoff plans with a separately authorized executor and
return actual tool outcomes, identifiers and audit evidence. Do not execute
account resets without verified identity. The default frontend chat now connects to POST /api/support and displays actual
trace and source evidence. See docs/chat-agent-integration.md for setup. All requests are
stateless; there is no cross-user memory or authenticated session. This remains
a local synthetic-data prototype, not a production service.
