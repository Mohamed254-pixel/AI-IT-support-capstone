"""Real FastAPI → LangGraph → pgvector/MCP tests in owned, isolated PostgreSQL schemas.

Unmigrated/fault API URLs exclude public and PR #6 forwards that restriction to MCP.
Conflicting dotenv URLs also target owned schemas; no failure probe can fall back
to existing local demo tables.
"""

import json
import os
import socket
import subprocess
import sys
import time
from contextlib import contextmanager
from datetime import datetime
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

import pytest
from sqlalchemy import func, select, text
from sqlalchemy.orm import Session

from backend.data_engineering.generate import write_dataset
from backend.data_engineering.pipeline import run_pipeline
from backend.db.models import Ticket
from backend.rag.retriever import KnowledgeRetriever
from tests.conftest import isolated_postgres, migrate

pytestmark = pytest.mark.postgres
ROOT = Path(__file__).resolve().parents[2]


def database_url(engine, include_public=False):
    with engine.connect() as connection:
        schema = connection.scalar(text("SELECT current_schema()"))
    assert schema.startswith("resolve_test_")
    path = schema + (",public" if include_public else "")
    return engine.url.update_query_dict({"options": "-csearch_path=" + path}).render_as_string(
        hide_password=False
    )


def request(base, path, body=None):
    req = Request(
        base + path,
        data=json.dumps(body).encode() if body is not None else None,
        headers={"Content-Type": "application/json"},
    )
    try:
        with urlopen(req, timeout=75) as response:
            return response.status, json.load(response)
    except HTTPError as error:
        return error.code, json.loads(error.read())


@pytest.fixture(scope="module")
def support_engine(tmp_path_factory):
    with isolated_postgres() as engine:
        migrate(engine)
        directory = tmp_path_factory.mktemp("support-records")
        write_dataset(directory / "raw")
        run_pipeline(engine, KnowledgeRetriever(engine), directory / "raw", directory / "processed")
        yield engine


@pytest.fixture
def live_api(support_engine, tmp_path):
    return make_launcher(support_engine, tmp_path)


@pytest.fixture
def ticket_api(migrated_engine, tmp_path):
    return make_launcher(migrated_engine, tmp_path)


def make_launcher(support_engine, tmp_path):
    @contextmanager
    def launch(child_engine=None, api_engine=None, api_public=True):
        parent = api_engine if api_engine is not None else support_engine
        child = child_engine if child_engine is not None else parent
        directory = tmp_path / str(time.monotonic_ns())
        directory.mkdir()
        # Only a test-local config file; no repository .env or application code is changed.
        (directory / ".env").write_text(
            "DATABASE_URL=" + database_url(child) + "\nDEMO_MODE=true\n"
        )
        with socket.socket() as sock:
            sock.bind(("127.0.0.1", 0))
            port = sock.getsockname()[1]
        base = f"http://127.0.0.1:{port}"
        env = {
            **os.environ,
            "DATABASE_URL": database_url(parent, include_public=api_public),
            "DEMO_MODE": "true",
            "RESOLVE_ENABLE_OPENAI": "0",
            "LANGSMITH_TRACING": "false",
            "HF_HUB_OFFLINE": "1",
            "EMBEDDING_CACHE_DIRECTORY": str(ROOT / "data/models"),
        }
        with (directory / "server.log").open("w") as output:
            process = subprocess.Popen(
                [
                    sys.executable,
                    "-m",
                    "uvicorn",
                    "backend.main:app",
                    "--host",
                    "127.0.0.1",
                    "--port",
                    str(port),
                ],
                cwd=directory,
                env=env,
                stdout=output,
                stderr=subprocess.STDOUT,
            )
            try:
                for _ in range(150):
                    if process.poll() is not None:
                        pytest.fail("Support API exited; inspect test-local server.log")
                    try:
                        if request(base, "/health")[0] == 200:
                            break
                    except (OSError, URLError):
                        pass
                    time.sleep(0.1)
                else:
                    pytest.fail("Support API did not start")
                yield base
            finally:
                process.terminate()
                try:
                    process.wait(timeout=10)
                except subprocess.TimeoutExpired:
                    process.kill()
                    process.wait(timeout=5)

    return launch


def ticket_count(engine):
    with Session(engine) as session:
        return session.scalar(select(func.count()).select_from(Ticket))


def test_scenario_a_real_knowledge_retrieval(live_api):
    with live_api() as base:
        status, body = request(base, "/api/support", {"message": "My VPN keeps disconnecting."})
    assert status == 200
    assert body["trace"] == ["Intake", "Knowledge"]
    assert body["mode"] == "extractive" and body["ticket"] is None
    assert any(hit["documentId"] == "kb-vpn-disconnect" for hit in body["sources"])
    assert all(
        hit["sourceReference"].startswith("synthetic://knowledge/") for hit in body["sources"]
    )
    assert all(hit["distanceMetric"] == "cosine" for hit in body["sources"])


def test_scenario_b_exact_ticket_wording(ticket_api):
    with ticket_api() as base:
        status, body = request(
            base, "/api/support", {"message": "Create a support ticket for my VPN."}
        )
    assert status == 200
    assert body["outcome"] == "workflow_executed", body["trace"]


def test_recognized_ticket_wording_real_mcp_persistence(ticket_api, migrated_engine):
    before = ticket_count(migrated_engine)
    with ticket_api() as base:
        status, body = request(base, "/api/support", {"message": "Create a ticket for my VPN."})
        assert status == 200, body
        assert body["trace"] == ["Intake", "Workflow", "MCP"]
        assert body["outcome"] == "workflow_executed"
        ticket = body["ticket"]
        assert ticket["id"] == body["handoff"]["result"]["ticket_id"]
        assert ticket["status"] == "Open" and ticket["team"] == "Network Operations"
        assert datetime.fromisoformat(ticket["createdAt"]).tzinfo is not None
        assert datetime.fromisoformat(ticket["updatedAt"]) >= datetime.fromisoformat(
            ticket["createdAt"]
        )
        assert ticket["events"][0]["eventType"] == "created"
        assert ticket["events"][0]["previousStatus"] is None
        assert ticket["events"][0]["newStatus"] == "Open"
        code, read = request(base, "/api/tickets/" + ticket["id"])
        assert code == 200 and read == ticket
        assert request(base, "/api/tickets?q=" + ticket["id"])[1]["items"][0]["id"] == ticket["id"]
    with Session(migrated_engine) as session:
        assert session.get(Ticket, ticket["id"]).title == ticket["title"]
    assert ticket_count(migrated_engine) == before + 1


def test_scenario_c_exact_escalation_wording(ticket_api, migrated_engine):
    before = ticket_count(migrated_engine)
    with ticket_api() as base:
        status, body = request(
            base, "/api/support", {"message": "My VPN still isn't working. I need IT support."}
        )
    assert status == 200
    assert body["trace"] == ["Intake", "Escalation", "Workflow", "MCP"]
    assert body["outcome"] == "workflow_executed"
    assert body["ticket"]["status"] == "Escalated"
    assert body["ticket"]["events"][0]["newStatus"] == "Escalated"
    assert body["ticket"]["id"] == body["handoff"]["result"]["ticket_id"]
    assert ticket_count(migrated_engine) == before + 1


def test_mcp_uses_exported_api_database_despite_conflicting_dotenv(
    live_api, migrated_engine, support_engine
):
    before = ticket_count(support_engine)
    with live_api(child_engine=migrated_engine) as base:
        status, body = request(base, "/api/support", {"message": "Create a ticket for my VPN."})
        assert status == 200 and body["outcome"] == "workflow_executed", body
        ticket_id = body["ticket"]["id"]
        assert request(base, "/api/tickets/" + ticket_id)[0] == 200
    assert ticket_count(support_engine) == before + 1
    assert ticket_count(migrated_engine) == 0


def test_database_mismatch_receipt_is_rejected_against_real_database(client, monkeypatch):
    """Fault-injected graph receipt, real PostgreSQL read; no fake success can escape."""
    from types import SimpleNamespace

    state = {
        "category": "VPN",
        "priority": "Medium",
        "intent": "workflow",
        "trace": ["Intake", "Workflow", "MCP"],
        "outcome": "workflow_executed",
        "answer": "A tool reported creation.",
        "handoff": {
            "action": "create_ticket",
            "executed": True,
            "requires_authorization": False,
            "result": {
                "ticket_id": "IT-nonexistent-receipt",
                "title": "VPN test",
                "category": "VPN",
                "priority": "Medium",
                "status": "Open",
                "team": "Network Operations",
                "executed": True,
            },
        },
    }
    monkeypatch.setattr("agents.service.get_graph", lambda: SimpleNamespace(invoke=lambda _: state))
    response = client.post("/api/support", json={"message": "Create a ticket for VPN"})
    assert response.status_code == 502
    assert response.json()["error"]["code"] == "WORKFLOW_DATABASE_MISMATCH"


def test_real_mcp_database_failure_has_safe_error(live_api, pg_engine):
    with live_api(api_engine=pg_engine, api_public=False) as base:
        status, body = request(base, "/api/support", {"message": "Create a ticket for my VPN."})
    assert status == 503
    assert body["error"]["code"] == "SUPPORT_DEPENDENCY_UNAVAILABLE"
    assert body["error"]["fields"] == {}
    assert "postgresql" not in json.dumps(body) and "SELECT" not in json.dumps(body)


def test_real_retrieval_database_failure_is_503(live_api, pg_engine):
    with live_api(api_engine=pg_engine, api_public=False) as base:
        status, body = request(base, "/api/support", {"message": "My VPN keeps disconnecting."})
    assert status == 503
    assert body["error"]["code"] == "KNOWLEDGE_UNAVAILABLE"


def test_recognized_escalation_persists(ticket_api, migrated_engine):
    before = ticket_count(migrated_engine)
    with ticket_api() as base:
        status, body = request(base, "/api/support", {"message": "VPN still not working"})
    assert status == 200
    assert body["trace"] == ["Intake", "Escalation", "Workflow", "MCP"]
    assert body["outcome"] == "workflow_executed"
    assert body["ticket"]["status"] == "Escalated"
    assert body["ticket"]["events"][0]["newStatus"] == "Escalated"
    assert body["ticket"]["id"] == body["handoff"]["result"]["ticket_id"]
    assert ticket_count(migrated_engine) == before + 1


@pytest.mark.rag
def test_recall_evaluation_cli(support_engine, tmp_path):
    write_dataset(tmp_path / "raw")
    output = tmp_path / "retrieval.json"
    env = {
        **os.environ,
        "DATABASE_URL": database_url(support_engine, include_public=True),
        "RESOLVE_ENABLE_OPENAI": "0",
        "HF_HUB_OFFLINE": "1",
        "EMBEDDING_CACHE_DIRECTORY": str(ROOT / "data/models"),
    }
    measured = subprocess.run(
        [
            sys.executable,
            "-m",
            "scripts.evaluate_rag",
            "--scenarios",
            str(tmp_path / "raw/evaluation.jsonl"),
            "--output",
            str(output),
        ],
        cwd=ROOT,
        env=env,
        capture_output=True,
        text=True,
        timeout=90,
    )
    assert measured.returncode == 0, "Retrieval evaluation failed; see local test output"
    report = json.loads(output.read_text())
    print("Actual retrieval measurement:", measured.stdout)
    assert report["scenarioCount"] == 25
    assert report["generationEvaluated"] is False and report["synthetic"] is True
    assert report["value"] >= 0.70  # Actual measurement is printed; threshold is not the result.


def test_alembic_check_reports_no_schema_drift(support_engine):
    from alembic import command
    from alembic.config import Config

    config = Config(str(ROOT / "alembic.ini"))
    with support_engine.begin() as connection:
        schema = connection.scalar(text("SELECT current_schema()"))
        assert schema.startswith("resolve_test_")
        config.attributes["connection"] = connection
        # Read-only autogeneration reflects unqualified models in current_schema().
        # Qualifying only the version table would incorrectly detect its unqualified twin.
        assert (
            connection.scalar(text(f'SELECT version_num FROM "{schema}".alembic_version'))
            == "0002_pgvector"
        )
        command.check(config)
        assert connection.scalar(text("SELECT version_num FROM alembic_version")) == "0002_pgvector"


def test_empty_index_routes_all_four_agents_to_mcp(ticket_api, migrated_engine):
    """A migrated but unseeded index returns no evidence without model downloads."""
    with ticket_api() as base:
        status, body = request(base, "/api/support", {"message": "My VPN keeps disconnecting."})
    assert status == 200, body
    assert body["trace"] == ["Intake", "Knowledge", "Escalation", "Workflow", "MCP"]
    assert body["ticket"]["status"] == "Escalated"
    assert body["ticket"]["priority"] == "High"
    assert body["ticket"]["team"] == "Network Operations"
    assert ticket_count(migrated_engine) == 1
