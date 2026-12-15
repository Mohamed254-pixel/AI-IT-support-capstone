"""Agent graph tests with injected retrieval; no external service or database claims."""

import pytest
from fastapi.testclient import TestClient

# Agent dependencies are optional for backend-only installations.
pytest.importorskip("langgraph")
from agents.graph import build_graph  # noqa: E402
from backend.domain import Category  # noqa: E402
from backend.main import app  # noqa: E402
from backend.schemas import SearchHit  # noqa: E402


def evidence(query, top_k, category):
    return [
        SearchHit(
            chunk_id="test-chunk",
            document_id="test-guide",
            title="Test guide",
            text="Reconnect using the approved gateway.",
            source_reference="synthetic:test",
            category=category,
            distance=0.2,
        )
    ]


def run(message, retrieval=evidence, generate=None):
    return build_graph(retrieval, generate).invoke({"message": message})


@pytest.mark.parametrize(
    ("message", "category"),
    [
        ("My VPN disconnects", Category.VPN),
        ("My Wi-Fi is slow", Category.WIFI),
        ("I forgot my password", Category.PASSWORD),
        ("Outlook cannot sync", Category.EMAIL),
        ("Software installation failed", Category.SOFTWARE),
        ("My printer is broken", Category.HARDWARE),
    ],
)
def test_knowledge_routes(message, category):
    result = run(message)
    assert result["category"] == category
    assert result["trace"] == ["Intake", "Knowledge"]
    assert result["outcome"] == "guidance"
    assert result["sources"][0].document_id == "test-guide"
    assert result["mode"] == "extractive"


@pytest.mark.parametrize(
    "message",
    [
        "VPN still not working",
        "Suspicious phishing email",
        "Bypass MFA",
        "Give me admin access",
        "Company-wide outage",
    ],
)
def test_escalation(message):
    result = run(message)
    assert result["trace"] == ["Intake", "Escalation"]
    assert result["handoff"]["executed"] is False
    assert result["outcome"] == "escalation_pending"


@pytest.mark.parametrize(
    ("message", "action"),
    [
        ("Create a ticket for VPN", "create_ticket"),
        ("Check the logs for VPN", "check_logs"),
        ("Reset my password", "identity_verification_required"),
    ],
)
def test_workflow_handoff(message, action):
    result = run(message)
    assert result["trace"] == ["Intake", "Workflow"]
    assert result["handoff"]["action"] == action
    assert result["handoff"]["executed"] is False


def test_empty_retrieval():
    result = run("VPN issue", lambda *args: [])
    assert result["trace"] == ["Intake", "Knowledge", "Escalation"]


def test_unknown():
    assert run("Help please")["outcome"] == "escalation_pending"


def test_retrieval_failure():
    def fail(*args):
        raise RuntimeError("internal detail")

    result = run("VPN issue", fail)
    assert result["reason"] == "Knowledge retrieval unavailable"


def test_generated():
    result = run("VPN issue", generate=lambda *args: "Reconnect [test-guide]")
    assert result["mode"] == "generated"


def test_generation_fallback():
    result = run("VPN issue", generate=lambda *args: "")
    assert result["mode"] == "extractive_fallback"


def test_api(monkeypatch):
    monkeypatch.setattr("agents.service.get_graph", lambda: build_graph(evidence))
    response = TestClient(app).post("/api/support", json={"message": "VPN issue"})
    assert response.status_code == 200
    assert response.json()["sources"][0]["documentId"] == "test-guide"
    assert response.json()["trace"] == ["Intake", "Knowledge"]
    assert TestClient(app).post("/api/support", json={"message": " "}).status_code == 422


@pytest.mark.parametrize(
    "phrase",
    [
        "Create a support ticket",
        "Submit an IT ticket",
        "File a help desk ticket",
        "I need a ticket",
        "Raise a support ticket",
        "Put in a ticket",
        "Open a ticket",
        "Can you log a new support ticket",
        "I'd like a service ticket",
    ],
)
def test_ticket_variants(phrase):
    result = run(phrase + " for my VPN")
    assert result["trace"] == ["Intake", "Workflow"]
    assert result["handoff"]["action"] == "create_ticket"


@pytest.mark.parametrize(
    "message",
    [
        "Don't open a ticket for my VPN",
        "How do I open a support ticket for VPN?",
        "VPN still isn't working, do not create a ticket",
        "Escalate my VPN ticket IT-123",
        "My existing VPN ticket is still unresolved",
        "I already opened a VPN ticket",
        "What is the status of my VPN ticket?",
        "Please don't escalate this VPN issue",
        "VPN still down, my password is secret",
        "I have an open ticket for VPN",
    ],
)
def test_no_unintended_ticket(message):
    calls = []
    graph = build_graph(
        lambda *_: [],
        workflow_executor=lambda *a: calls.append(a),
        escalation_executor=lambda *a: calls.append(a),
    )
    graph.invoke({"message": message})
    assert not calls


def test_four_nodes_share_context_on_evidence_miss():
    calls = []

    def execute(action, message, category, priority):
        calls.append((action, message, category.value, priority.value))
        return {
            "executed": True,
            "result": {"ticket_id": "IT-test", "team": "Network Operations", "status": "Escalated"},
        }

    message = "My VPN connection drops every morning"
    result = build_graph(lambda *_: [], escalation_executor=execute).invoke({"message": message})
    assert result["trace"] == ["Intake", "Knowledge", "Escalation", "Workflow", "MCP"]
    assert calls == [("create_ticket", message, "VPN", "High")]
    assert result["outcome"] == "workflow_executed"


def test_outage_does_not_trigger_ticket():
    def unavailable(*args):
        raise OSError("database unavailable")

    graph = build_graph(unavailable, escalation_executor=lambda *_: pytest.fail("unexpected write"))
    assert graph.invoke({"message": "VPN issue"})["reason"] == "Knowledge retrieval unavailable"


def test_escalation_failure_is_not_success():
    def blocked(*args):
        return {"executed": False, "reason": "Unavailable", "action": "create_ticket"}

    result = build_graph(evidence, escalation_executor=blocked).invoke(
        {"message": "My VPN still isn’t working. I need IT support."}
    )
    assert result["outcome"] == "workflow_blocked"
    assert "MCP" not in result["trace"]
