"""Opt-in browser → Next Route Handler → real FastAPI → isolated PostgreSQL/pgvector."""

import os
import socket
import subprocess
import time
import uuid
from pathlib import Path
from urllib.error import URLError
from urllib.request import urlopen

import pytest
from sqlalchemy import select, text
from sqlalchemy.orm import Session

from backend.db.models import Ticket

pytestmark = pytest.mark.skipif(
    os.getenv("RUN_FRONTEND_INTEGRATION") != "1",
    reason="Set RUN_FRONTEND_INTEGRATION=1 after npm ci and npm run build",
)
ROOT = Path(__file__).resolve().parents[2]


def free_port():
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


def wait_ready(process, url):
    deadline = time.monotonic() + 60
    while time.monotonic() < deadline:
        if process.poll() is not None:
            raise AssertionError(f"Local server exited with {process.returncode}; see server logs")
        try:
            with urlopen(url, timeout=1) as response:
                if response.status == 200:
                    return
        except (URLError, TimeoutError):
            time.sleep(0.2)
    raise AssertionError(f"Timed out starting local server: {url}")


def test_browser_fastapi_postgres_persistence(seeded_engine, tmp_path):
    """Migrations and synthetic RAG ingestion run in seeded_engine's owned test schema."""
    with seeded_engine.connect() as connection:
        schema = connection.scalar(text("SELECT current_schema()"))
    assert schema.startswith("resolve_test_")
    url = seeded_engine.url.update_query_dict({"options": f"-csearch_path={schema},public"})
    api_port, web_port = free_port(), free_port()
    tag = "E2E-" + uuid.uuid4().hex[:10]
    env = {
        **os.environ,
        "DATABASE_URL": url.render_as_string(hide_password=False),
        "FASTAPI_BASE_URL": f"http://127.0.0.1:{api_port}",
        "RESOLVE_E2E_BASE_URL": f"http://127.0.0.1:{web_port}",
        "RESOLVE_E2E_TAG": tag,
        "DEMO_MODE": "true",
        "RESOLVE_ENABLE_OPENAI": "0",
    }
    processes = []
    with (tmp_path / "api.log").open("w") as api_log, (tmp_path / "next.log").open("w") as web_log:
        try:
            processes.append(
                subprocess.Popen(
                    [
                        str(ROOT / ".venv/bin/python"),
                        "-m",
                        "uvicorn",
                        "backend.main:app",
                        "--host",
                        "127.0.0.1",
                        "--port",
                        str(api_port),
                    ],
                    cwd=ROOT,
                    env=env,
                    stdout=api_log,
                    stderr=subprocess.STDOUT,
                )
            )
            wait_ready(processes[-1], f"http://127.0.0.1:{api_port}/health")
            # Start the production build directly so termination owns the actual server process.
            processes.append(
                subprocess.Popen(
                    [
                        "node",
                        "node_modules/next/dist/bin/next",
                        "start",
                        "--hostname",
                        "127.0.0.1",
                        "--port",
                        str(web_port),
                    ],
                    cwd=ROOT / "frontend",
                    env=env,
                    stdout=web_log,
                    stderr=subprocess.STDOUT,
                )
            )
            wait_ready(processes[-1], env["RESOLVE_E2E_BASE_URL"])
            result = subprocess.run(
                ["npm", "run", "test:e2e"],
                cwd=ROOT / "frontend",
                env=env,
                capture_output=True,
                text=True,
                timeout=420,
            )
            print(result.stdout)
            assert result.returncode == 0, result.stdout + result.stderr
            # Independent SQL assertion proves persistence outside the browser and HTTP sessions.
            with Session(seeded_engine) as session:
                tickets = session.scalars(select(Ticket).where(Ticket.title.startswith(tag))).all()
                assert len(tickets) == 2, "Both desktop and mobile creates must reach PostgreSQL"
                assert all(ticket.status.value == "Resolved" for ticket in tickets)
                assert all(
                    ticket.id.startswith("IT-") and "SYN" not in ticket.id for ticket in tickets
                )
        finally:
            for process in reversed(processes):
                process.terminate()
                try:
                    process.wait(timeout=10)
                except subprocess.TimeoutExpired:
                    process.kill()
                    process.wait(timeout=5)
