"""Tests for LangGraph workflow automation routing."""

from agents.graph import build_graph


def fake_retrieve(message, top_k, category):
    return []


def test_graph_executes_ticket_workflow():
    calls = []

    def fake_workflow_executor(action, message, category, priority):
        calls.append(
            {
                "action": action,
                "message": message,
                "category": category,
                "priority": priority,
            }
        )

        return {
            "action": "create_ticket",
            "executed": True,
            "requires_authorization": False,
            "result": {
                "ticket_id": "IT-TEST-002",
                "title": "VPN test ticket",
                "category": "VPN",
                "priority": "Medium",
                "status": "Open",
                "team": "Network Operations",
                "executed": True,
            },
        }

    graph = build_graph(
        fake_retrieve,
        workflow_executor=fake_workflow_executor,
    )

    result = graph.invoke({"message": "Create a ticket for my VPN disconnecting."})

    assert result["intent"] == "workflow"
    assert result["outcome"] == "workflow_executed"
    assert result["trace"] == ["Intake", "Workflow", "MCP"]
    assert result["handoff"]["executed"] is True
    assert "IT-TEST-002" in result["answer"]

    assert len(calls) == 1
    assert calls[0]["action"] == "create_ticket"


def test_graph_blocks_password_reset_workflow():
    def fake_workflow_executor(action, message, category, priority):
        return {
            "action": action,
            "executed": False,
            "reason": "Workflow action is not approved for automatic execution.",
        }

    graph = build_graph(
        fake_retrieve,
        workflow_executor=fake_workflow_executor,
    )

    result = graph.invoke({"message": "Reset my password."})

    assert result["intent"] == "workflow"
    assert result["outcome"] == "workflow_blocked"
    assert result["trace"] == ["Intake", "Workflow"]
    assert result["handoff"]["executed"] is False
    assert "not approved" in result["answer"].lower()
