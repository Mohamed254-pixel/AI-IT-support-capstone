"""Tests for approved workflow automation and MCP handoff."""

from backend.domain import Category, Priority
from workflows.executor import WorkflowExecutor


def test_create_ticket_workflow_executes_approved_action():
    calls = []

    def fake_create_ticket(title, description, category, priority):
        calls.append(
            {
                "title": title,
                "description": description,
                "category": category,
                "priority": priority,
            }
        )

        return {
            "ticket_id": "IT-TEST-001",
            "title": title,
            "category": category,
            "priority": priority,
            "status": "Open",
            "team": "Network Operations",
            "executed": True,
        }

    executor = WorkflowExecutor(fake_create_ticket)

    result = executor.execute(
        action="create_ticket",
        message="Create a ticket for my VPN disconnecting.",
        category=Category.VPN,
        priority=Priority.MEDIUM,
    )

    assert result["executed"] is True
    assert result["action"] == "create_ticket"
    assert result["requires_authorization"] is False
    assert result["result"]["ticket_id"] == "IT-TEST-001"

    assert len(calls) == 1
    assert calls[0]["category"] == "VPN"
    assert calls[0]["priority"] == "Medium"
    assert calls[0]["description"] == "Create a ticket for my VPN disconnecting."


def test_unapproved_workflow_is_blocked():
    calls = []

    def fake_create_ticket(title, description, category, priority):
        calls.append((title, description, category, priority))
        raise AssertionError("Ticket tool must not execute")

    executor = WorkflowExecutor(fake_create_ticket)

    result = executor.execute(
        action="identity_verification_required",
        message="Reset my password.",
        category=Category.PASSWORD,
        priority=Priority.MEDIUM,
    )

    assert result["executed"] is False
    assert result["action"] == "identity_verification_required"
    assert "not approved" in result["reason"].lower()
    assert calls == []


def test_create_ticket_requires_recognized_category():
    calls = []

    def fake_create_ticket(title, description, category, priority):
        calls.append((title, description, category, priority))
        raise AssertionError("Ticket tool must not execute")

    executor = WorkflowExecutor(fake_create_ticket)

    result = executor.execute(
        action="create_ticket",
        message="Create a ticket for this problem.",
        category=None,
        priority=Priority.MEDIUM,
    )

    assert result["executed"] is False
    assert result["action"] == "create_ticket"
    assert "category" in result["reason"].lower()
    assert calls == []


def test_mcp_failure_does_not_claim_ticket_was_created():
    def failing_create_ticket(title, description, category, priority):
        raise RuntimeError("MCP server unavailable")

    executor = WorkflowExecutor(failing_create_ticket)

    result = executor.execute(
        action="create_ticket",
        message="Create a ticket for my VPN disconnecting.",
        category=Category.VPN,
        priority=Priority.MEDIUM,
    )

    assert result["executed"] is False
    assert result["action"] == "create_ticket"
    assert "no ticket was created" in result["reason"].lower()
