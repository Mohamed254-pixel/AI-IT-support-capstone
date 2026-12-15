"""Four bounded agents sharing state via LangGraph."""

import re
from collections.abc import Callable
from typing import TypedDict

from langgraph.graph import END, START, StateGraph

from backend.domain import Category, Priority, assigned_team
from backend.schemas import SearchHit


class SupportState(TypedDict, total=False):
    message: str
    category: Category | None
    priority: Priority
    intent: str
    trace: list[str]
    sources: list[SearchHit]
    answer: str
    outcome: str
    reason: str
    handoff: dict
    mode: str


Retrieve = Callable[[str, int, Category | None], list[SearchHit]]
Generate = Callable[[str, list[SearchHit]], str]
WorkflowExecute = Callable[[str, str, Category | None, Priority], dict]

PATTERNS = {
    Category.VPN: r"\bvpn\b|remote access",
    Category.WIFI: r"wi[ -]?fi|wireless|internet|network",
    Category.PASSWORD: r"password|locked out|account lock|\bmfa\b|sign.in|login",
    Category.EMAIL: r"email|outlook|mailbox",
    Category.SOFTWARE: r"software|install|application|\bapp\b|update",
    Category.HARDWARE: r"hardware|laptop|printer|monitor|keyboard|battery",
}


def intake(state: SupportState) -> dict:
    message = state["message"].lower()
    category = next((c for c, pattern in PATTERNS.items() if re.search(pattern, message)), None)
    risky = re.search(
        r"phish|ransomware|malware|suspicious|breach|stolen|"
        r"bypass|disable (?:the )?(?:mfa|firewall|security)|"
        r"admin access|administrator access|without permission|verification code",
        message,
    )
    urgent = risky or re.search(r"company.wide|all employees|production outage", message)
    unresolved = re.search(
        r"still (?:not|cannot|can.t|fails|broken)|didn.t work|human agent|escalate", message
    )
    action = re.search(
        r"create (?:a )?ticket|open (?:a )?ticket|check (?:the )?logs|reset my password", message
    )
    intent = "escalate" if urgent or unresolved else "workflow" if action else "knowledge"
    return {
        "category": category,
        "priority": Priority.URGENT if urgent else Priority.HIGH if unresolved else Priority.MEDIUM,
        "intent": intent,
        "trace": ["Intake"],
    }


def build_graph(
    retrieve: Retrieve,
    generate: Generate | None = None,
    max_distance: float = 0.55,
    workflow_executor: WorkflowExecute | None = None,
):
    """Inject real retrieval and optional generation; no side effects or fake tool success."""

    def knowledge(state: SupportState) -> dict:
        trace = state["trace"] + ["Knowledge"]
        if state["category"] is None:
            return {"trace": trace, "reason": "Unrecognized support category", "sources": []}
        try:
            hits = [
                hit
                for hit in retrieve(state["message"], 3, state["category"])
                if hit.category == state["category"] and 0 <= hit.distance <= max_distance
            ]
        except Exception:
            return {"trace": trace, "reason": "Knowledge retrieval unavailable", "sources": []}
        if not hits:
            return {"trace": trace, "reason": "No sufficiently relevant evidence", "sources": []}
        answer = "\n\n".join(f"{hit.title}:\n{hit.text}" for hit in hits)
        mode = "extractive"
        if generate:
            try:
                generated = generate(state["message"], hits).strip()
                if not generated:
                    raise ValueError("Empty generation")
                answer, mode = generated, "generated"
            except Exception:
                mode = "extractive_fallback"
        return {
            "trace": trace,
            "sources": hits,
            "answer": answer,
            "mode": mode,
            "outcome": "guidance",
        }

    def workflow(state: SupportState) -> dict:
        message = state["message"].lower()

        action = "check_logs" if "logs" in message else "create_ticket"

        if "reset" in message and "password" in message:
            action = "identity_verification_required"

        trace = state["trace"] + ["Workflow"]

        if workflow_executor is None:
            return {
                "trace": trace,
                "outcome": "workflow_pending",
                "handoff": {
                    "action": action,
                    "executed": False,
                    "requires_authorization": True,
                },
                "answer": "Workflow automation is unavailable.",
            }

        result = workflow_executor(
            action,
            state["message"],
            state.get("category"),
            state["priority"],
        )

        if result.get("executed"):
            ticket = result["result"]

            return {
                "trace": trace + ["MCP"],
                "outcome": "workflow_executed",
                "handoff": result,
                "answer": (
                    f"Support ticket {ticket['ticket_id']} was created successfully "
                    f"and assigned to {ticket['team']}."
                ),
            }

        return {
            "trace": trace,
            "outcome": "workflow_blocked",
            "handoff": result,
            "reason": result.get("reason"),
            "answer": result.get(
                "reason",
                "The requested workflow could not be executed.",
            ),
        }

    def escalation(state: SupportState) -> dict:
        reason = state.get("reason", "Human review requested or required")
        category = state.get("category")
        return {
            "trace": state["trace"] + ["Escalation"],
            "outcome": "escalation_pending",
            "reason": reason,
            "handoff": {
                "action": "escalate",
                "executed": False,
                "requires_authorization": True,
                "team": assigned_team(category) if category else "Service Desk",
            },
            "answer": "Please contact authorized IT support. Human handoff is recommended; "
            "no ticket or notification has been created.",
        }

    def route_intake(state: SupportState) -> str:
        return state["intent"]

    def route_knowledge(state: SupportState) -> str:
        return END if state.get("sources") else "escalate"

    graph = StateGraph(SupportState)
    graph.add_node("intake", intake)
    graph.add_node("knowledge", knowledge)
    graph.add_node("workflow", workflow)
    graph.add_node("escalate", escalation)
    graph.add_edge(START, "intake")
    graph.add_conditional_edges(
        "intake",
        route_intake,
        {
            "knowledge": "knowledge",
            "workflow": "workflow",
            "escalate": "escalate",
        },
    )
    graph.add_conditional_edges("knowledge", route_knowledge, {END: END, "escalate": "escalate"})
    graph.add_edge("workflow", END)
    graph.add_edge("escalate", END)
    return graph.compile()
