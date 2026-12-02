import pytest
from sqlalchemy.exc import OperationalError

from backend.db.session import get_db
from backend.main import app

pytestmark = pytest.mark.postgres


def test_ticket_creation_status_history_and_noop_update(client):
    payload = {
        "title": "VPN keeps dropping",
        "description": "Synthetic VPN connection fails during calls",
        "category": "VPN",
        "priority": "High",
    }
    response = client.post("/api/tickets", json=payload)
    assert response.status_code == 201
    ticket = response.json()
    assert ticket["id"].startswith("IT-") and ticket["synthetic"] is True
    assert ticket["team"] == "Network Operations" and ticket["status"] == "Open"
    assert ticket["events"][0]["eventType"] == "created"
    response = client.patch(
        f"/api/tickets/{ticket['id']}", json={"status": "Escalated", "category": "Password"}
    )
    assert response.status_code == 200
    updated = response.json()
    assert updated["team"] == "Identity & Access"
    assert updated["events"][-1]["previousStatus"] == "Open"
    assert updated["events"][-1]["newStatus"] == "Escalated"
    assert updated["updatedAt"] >= updated["createdAt"]
    repeated = client.patch(f"/api/tickets/{ticket['id']}", json={"status": "Escalated"}).json()
    assert len(repeated["events"]) == 2


def test_filters_pagination_and_feedback(client):
    page = client.get("/api/tickets", params={"limit": 7, "offset": 7}).json()
    assert page["total"] == 200 and len(page["items"]) == 7
    filtered = client.get("/api/tickets", params={"category": "VPN", "priority": "High"}).json()
    assert all(row["category"] == "VPN" and row["priority"] == "High" for row in filtered["items"])
    assert client.get("/api/tickets", params={"q": "%"}).json()["total"] == 0
    response = client.post(
        "/api/feedback",
        json={"ticketId": "IT-SYN-0001", "rating": 4, "resolutionOutcome": "Resolved"},
    )
    assert response.status_code == 201 and response.json()["rating"] == 4
    assert (
        client.post(
            "/api/feedback", json={"rating": 3, "resolutionOutcome": "Needs help"}
        ).status_code
        == 422
    )
    assert (
        client.post(
            "/api/feedback",
            json={"ticketId": "missing", "rating": 3, "resolutionOutcome": "Needs help"},
        ).status_code
        == 404
    )


def test_knowledge_search_logs_and_real_metrics(client):
    articles = client.get("/api/knowledge", params={"category": "Email"}).json()
    assert articles["total"] == 3
    assert (
        client.get("/api/knowledge/kb-outlook-sync")
        .json()["sourceReference"]
        .startswith("synthetic://")
    )
    result = client.post(
        "/api/knowledge/search",
        json={"query": "Why does my VPN disconnect?", "topK": 3, "category": "VPN"},
    )
    assert result.status_code == 200
    result = result.json()
    assert result["retrievalOnly"] is True and len(result["results"]) == 3
    assert result["results"][0]["distanceMetric"] == "cosine"
    assert (
        client.get("/api/logs", params={"service": "VPN", "severity": "Error"}).status_code == 200
    )
    metrics = client.get("/api/dashboard/metrics").json()
    assert metrics["measuredFromDatabase"] is True
    assert metrics["systemLogs"] == 150 and metrics["knowledgeArticles"] == 18
    assert (
        sum(
            metrics.get(key, 0)
            for key in ["openTickets", "resolvedTickets", "escalatedTickets", "inProgressTickets"]
        )
        == 200
    )


@pytest.mark.parametrize(
    "method,url,payload",
    [
        ("get", "/api/tickets?limit=0", None),
        ("get", "/api/tickets?offset=-1", None),
        ("get", "/api/tickets?category=Invalid", None),
        ("patch", "/api/tickets/IT-SYN-0001", {}),
        (
            "post",
            "/api/tickets",
            {"title": "a", "description": "SENSITIVE_REJECTED_INPUT", "category": "Invalid"},
        ),
        ("post", "/api/knowledge/search", {"query": " ", "topK": 100}),
    ],
)
def test_validation_errors_are_consistent_and_sanitized(client, method, url, payload):
    kwargs = {"json": payload} if payload is not None else {}
    response = getattr(client, method)(url, **kwargs)
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "VALIDATION_ERROR"
    assert "SENSITIVE_REJECTED_INPUT" not in response.text


def test_not_found_and_cors(client):
    assert client.get("/api/tickets/not-real").status_code == 404
    assert client.get("/api/knowledge/not-real").status_code == 404
    assert client.get("/not-real").json()["error"]["code"] == "NOT_FOUND"
    response = client.options(
        "/api/tickets",
        headers={"Origin": "http://localhost:3000", "Access-Control-Request-Method": "POST"},
    )
    assert response.headers["access-control-allow-origin"] == "http://localhost:3000"
    denied = client.options(
        "/api/tickets",
        headers={"Origin": "https://untrusted.example", "Access-Control-Request-Method": "POST"},
    )
    assert "access-control-allow-origin" not in denied.headers


def test_database_outage_is_sanitized_and_health_independent(client):
    def unavailable():
        raise OperationalError("private connection details", {}, Exception("secret"))
        yield

    app.dependency_overrides[get_db] = unavailable
    assert client.get("/health").json() == {"status": "ok"}
    response = client.get("/api/tickets")
    assert response.status_code == 503
    assert response.json()["error"]["code"] == "DATABASE_UNAVAILABLE"
    assert "secret" not in response.text
