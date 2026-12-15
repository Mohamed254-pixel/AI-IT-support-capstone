"""Backend-owned HTTP boundary regressions; no simulated records stand in for DB tests."""

from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

from backend.db.session import get_db
from backend.main import app


@pytest.fixture
def api(monkeypatch):
    previous = app.dependency_overrides.copy()
    app.dependency_overrides[get_db] = lambda: SimpleNamespace(get=lambda *args: None)
    try:
        with TestClient(app) as client:
            yield client
    finally:
        app.dependency_overrides.clear()
        app.dependency_overrides.update(previous)


def guidance():
    return {
        "category": "VPN",
        "priority": "Medium",
        "intent": "knowledge",
        "trace": ["Intake", "Knowledge"],
        "answer": "Reconnect using the approved gateway.",
        "outcome": "guidance",
        "mode": "extractive",
        "sources": [
            {
                "chunkId": "chunk-1",
                "documentId": "kb-vpn-disconnect",
                "title": "VPN guide",
                "text": "Use the approved gateway.",
                "sourceReference": "synthetic://knowledge/kb-vpn-disconnect",
                "category": "VPN",
                "distance": 0.2,
                "distanceMetric": "cosine",
            }
        ],
    }


def graph(monkeypatch, result=None, error=None):
    def invoke(state):
        if error:
            raise error
        return result

    monkeypatch.setattr("agents.service.get_graph", lambda: SimpleNamespace(invoke=invoke))


def receipt():
    return {
        "action": "create_ticket",
        "executed": True,
        "requires_authorization": False,
        "result": {
            "ticket_id": "IT-missing",
            "title": "VPN ticket",
            "category": "VPN",
            "priority": "Medium",
            "status": "Open",
            "team": "Network Operations",
            "executed": True,
        },
    }


def test_guidance_preserves_sources_and_extractive_mode(api, monkeypatch):
    graph(monkeypatch, guidance())
    response = api.post("/api/support", json={"message": "My VPN keeps disconnecting"})
    assert response.status_code == 200
    body = response.json()
    assert body["sources"][0]["sourceReference"] == "synthetic://knowledge/kb-vpn-disconnect"
    assert body["sources"][0]["documentId"] == "kb-vpn-disconnect"
    assert body["mode"] == "extractive" and body["ticket"] is None


@pytest.mark.parametrize(
    ("error", "status", "code"),
    [
        (RuntimeError("private provider or DSN"), 502, "SUPPORT_EXECUTION_FAILED"),
        (ConnectionError("private provider or DSN"), 503, "SUPPORT_DEPENDENCY_UNAVAILABLE"),
        (TimeoutError("private provider or DSN"), 504, "SUPPORT_TIMEOUT"),
        (ExceptionGroup("private", [TimeoutError("private")]), 504, "SUPPORT_TIMEOUT"),
    ],
)
def test_upstream_errors_are_safe_and_preserve_unknown_write_outcome(
    api, monkeypatch, error, status, code
):
    graph(monkeypatch, error=error)
    response = api.post("/api/support", json={"message": "Create a ticket for VPN"})
    assert response.status_code == status
    assert response.json()["error"]["code"] == code
    assert response.json()["error"]["fields"] == {}
    assert "private" not in response.text and "DSN" not in response.text
    assert "retrying" in response.json()["error"]["message"]


@pytest.mark.parametrize(
    "change", [{"outcome": "invented"}, {"trace": ["FakeAgent"]}, {"sources": []}, {"answer": ""}]
)
def test_invalid_graph_output_is_502_not_an_unhandled_validation_error(api, monkeypatch, change):
    graph(monkeypatch, {**guidance(), **change})
    response = api.post("/api/support", json={"message": "VPN issue"})
    assert response.status_code == 502
    assert response.json()["error"]["code"] == "INVALID_SUPPORT_RESPONSE"


def test_failed_retrieval_is_unavailable_not_a_successful_human_handoff(api, monkeypatch):
    graph(
        monkeypatch,
        {
            "category": "VPN",
            "priority": "Medium",
            "intent": "knowledge",
            "trace": ["Intake", "Knowledge", "Escalation"],
            "answer": "Human review recommended.",
            "sources": [],
            "outcome": "escalation_pending",
            "reason": "Knowledge retrieval unavailable",
            "handoff": {"action": "escalate", "executed": False, "requires_authorization": True},
        },
    )
    response = api.post("/api/support", json={"message": "VPN issue"})
    assert response.status_code == 503
    assert response.json()["error"]["code"] == "KNOWLEDGE_UNAVAILABLE"


def test_normal_blocked_and_pending_outcomes_remain_200(api, monkeypatch):
    for outcome, handoff, trace in [
        (
            "workflow_blocked",
            {"action": "check_logs", "executed": False, "reason": "Not approved"},
            ["Intake", "Workflow"],
        ),
        (
            "escalation_pending",
            {"action": "escalate", "executed": False, "requires_authorization": True},
            ["Intake", "Escalation"],
        ),
    ]:
        graph(
            monkeypatch,
            {
                "category": "VPN",
                "priority": "Medium",
                "intent": "workflow" if outcome == "workflow_blocked" else "escalate",
                "trace": trace,
                "answer": "No action was executed.",
                "outcome": outcome,
                "handoff": handoff,
            },
        )
        response = api.post("/api/support", json={"message": "VPN issue"})
        assert response.status_code == 200
        assert response.json()["ticket"] is None
        assert response.json()["handoff"]["executed"] is False


def test_no_false_success_when_mcp_ticket_is_not_in_api_database(api, monkeypatch):
    graph(
        monkeypatch,
        {
            "category": "VPN",
            "priority": "Medium",
            "intent": "workflow",
            "trace": ["Intake", "Workflow", "MCP"],
            "answer": "Ticket created.",
            "outcome": "workflow_executed",
            "handoff": receipt(),
        },
    )
    response = api.post("/api/support", json={"message": "Create a ticket for VPN"})
    assert response.status_code == 502
    assert response.json()["error"]["code"] == "WORKFLOW_DATABASE_MISMATCH"
    assert "before retrying" in response.json()["error"]["message"]


def test_graph_receives_original_request_without_silent_intent_rewriting(api, monkeypatch):
    seen = []

    def invoke(state):
        seen.append(state)
        return guidance()

    monkeypatch.setattr("agents.service.get_graph", lambda: SimpleNamespace(invoke=invoke))
    api.post("/api/support", json={"message": "Create a support ticket for my VPN"})
    assert seen == [{"message": "Create a support ticket for my VPN"}]


def test_missing_agent_dependency_has_actionable_503(api, monkeypatch):
    import sys

    monkeypatch.setitem(sys.modules, "agents.service", None)
    response = api.post("/api/support", json={"message": "VPN issue"})
    assert response.status_code == 503
    assert response.json()["error"]["code"] == "AGENT_DEPENDENCIES_UNAVAILABLE"


def test_openapi_documents_new_workflow_and_ticket_contract(api):
    schemas = api.get("/openapi.json").json()["components"]["schemas"]
    assert "workflow_executed" in schemas["SupportReply"]["properties"]["outcome"]["enum"]
    assert "ticket" in schemas["SupportReply"]["properties"]
    assert "ticket_id" in schemas["CreatedTicketResult"]["properties"]


def test_ticket_verification_database_failure_does_not_claim_success(api, monkeypatch):
    from sqlalchemy.exc import OperationalError

    def unavailable(*args):
        raise OperationalError("private SELECT", {}, RuntimeError("private DSN"))

    app.dependency_overrides[get_db] = lambda: SimpleNamespace(get=unavailable)
    graph(
        monkeypatch,
        {
            "category": "VPN",
            "priority": "Medium",
            "intent": "workflow",
            "trace": ["Intake", "Workflow", "MCP"],
            "answer": "Ticket created.",
            "outcome": "workflow_executed",
            "handoff": receipt(),
        },
    )
    response = api.post("/api/support", json={"message": "Create a ticket for VPN"})
    assert response.status_code == 503
    assert response.json()["error"]["code"] == "TICKET_VERIFICATION_UNAVAILABLE"
    assert "private" not in response.text


def test_ticket_receipt_without_creation_history_is_rejected(api, monkeypatch):
    app.dependency_overrides[get_db] = lambda: SimpleNamespace(get=lambda *args: object())
    monkeypatch.setattr("backend.api.agent_routes.detail", lambda *args: SimpleNamespace(events=[]))
    graph(
        monkeypatch,
        {
            "category": "VPN",
            "priority": "Medium",
            "intent": "workflow",
            "trace": ["Intake", "Workflow", "MCP"],
            "answer": "Ticket created.",
            "outcome": "workflow_executed",
            "handoff": receipt(),
        },
    )
    response = api.post("/api/support", json={"message": "Create a ticket for VPN"})
    assert response.status_code == 502
    assert response.json()["error"]["code"] == "TICKET_HISTORY_INCOMPLETE"


def test_documented_workflow_example_matches_public_schema():
    import json
    import re
    from pathlib import Path

    from backend.api.support_schemas import SupportReply

    guide = (Path(__file__).resolve().parents[2] / "docs/backend-integration.md").read_text()
    examples = [json.loads(block) for block in re.findall(r"```json\n(.*?)\n```", guide, re.S)]
    workflow = next(
        example for example in examples if example.get("outcome") == "workflow_executed"
    )
    validated = SupportReply.model_validate(workflow)
    assert validated.ticket.id == validated.handoff.result.ticket_id


def test_pr6_tool_outage_is_not_policy_block_or_false_no_write_claim(api, monkeypatch):
    reason = (
        "Ticket automation is temporarily unavailable. "
        "No ticket was created. Please contact IT support."
    )
    graph(
        monkeypatch,
        {
            "category": "VPN",
            "priority": "Medium",
            "intent": "workflow",
            "trace": ["Intake", "Workflow"],
            "answer": reason,
            "reason": reason,
            "outcome": "workflow_blocked",
            "handoff": {"action": "create_ticket", "executed": False, "reason": reason},
        },
    )
    response = api.post("/api/support", json={"message": "Create a ticket for VPN"})
    assert response.status_code == 503
    assert response.json()["error"]["code"] == "SUPPORT_DEPENDENCY_UNAVAILABLE"
    assert "may have been written" in response.json()["error"]["message"]
    assert "No ticket was created" not in response.text
