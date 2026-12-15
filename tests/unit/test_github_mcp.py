import asyncio
import json
from pathlib import Path

import httpx
import pytest
from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client
from mcp.server.fastmcp.exceptions import ToolError

from mcp_integration.github import create_github_issue
from mcp_integration.server import mcp


@pytest.fixture(autouse=True)
def configured(monkeypatch):
    monkeypatch.setenv("RESOLVE_GITHUB_REPOSITORY", "example/resolve-demo")
    monkeypatch.setenv("RESOLVE_GITHUB_TOKEN", "fictional-credential")
    monkeypatch.setattr(httpx, "post", lambda *a, **kw: pytest.fail("Unexpected HTTP request"))


def test_issue_via_sdk(monkeypatch):
    url = "https://github.com/example/resolve-demo/issues/42"

    def post(endpoint, **kwargs):
        assert endpoint == "https://api.github.com/repos/example/resolve-demo/issues"
        assert kwargs["headers"]["Authorization"] == "Bearer fictional-credential"
        assert kwargs["json"] == {"title": "Demo", "body": "Synthetic"}
        assert not kwargs["follow_redirects"] and kwargs["timeout"] == 10
        return httpx.Response(201, json={"number": 42, "html_url": url})

    monkeypatch.setattr(httpx, "post", post)
    result = asyncio.run(
        mcp.call_tool("create_github_issue", {"title": "Demo", "body": "Synthetic"})
    )
    assert json.loads(result[0].text) == {"executed": True, "number": 42, "url": url}


@pytest.mark.parametrize("status", [401, 403, 404, 410, 422, 429, 500, 307])
def test_error_is_safe(monkeypatch, status):
    def post(*args, **kwargs):
        return httpx.Response(status, text="fictional-credential")

    monkeypatch.setattr(httpx, "post", post)
    with pytest.raises(ToolError, match=str(status)) as error:
        create_github_issue("Demo")
    assert "fictional-credential" not in str(error.value)


@pytest.mark.parametrize("repo", ["", "org/..", "org/repo?x", "org/repo/other", "https://evil"])
def test_invalid_target(monkeypatch, repo):
    monkeypatch.setenv("RESOLVE_GITHUB_REPOSITORY", repo)
    with pytest.raises(ToolError, match="REPOSITORY"):
        create_github_issue("Demo")


def test_blank_title():
    with pytest.raises(ToolError, match="title"):
        create_github_issue(" ")


@pytest.mark.parametrize("failure", ["timeout", "bad_json", "wrong_url"])
def test_uncertain_write_is_not_retried(monkeypatch, failure):
    calls = []

    def post(*args, **kwargs):
        calls.append(1)
        if failure == "timeout":
            raise httpx.ReadTimeout("fictional-credential")
        if failure == "bad_json":
            return httpx.Response(201, text="invalid")
        return httpx.Response(201, json={"number": 42, "html_url": "https://example.org"})

    monkeypatch.setattr(httpx, "post", post)
    with pytest.raises(ToolError, match="before retrying") as error:
        create_github_issue("Demo")
    assert "fictional-credential" not in str(error.value)
    assert len(calls) == 1


def test_vscode_stdio_discovery_without_token():
    root = Path(__file__).resolve().parents[2]
    config = json.loads((root / ".vscode/mcp.json").read_text())["servers"]["resolve"]
    server = StdioServerParameters(
        command=config["command"].replace("${workspaceFolder}", str(root)),
        args=config["args"],
        cwd=config["cwd"].replace("${workspaceFolder}", str(root)),
        env={"RESOLVE_GITHUB_REPOSITORY": "example/resolve-demo", "RESOLVE_GITHUB_TOKEN": ""},
    )

    async def check():
        async with stdio_client(server) as streams, ClientSession(*streams) as session:
            await session.initialize()
            tools = {tool.name: tool for tool in (await session.list_tools()).tools}
            assert {"create_ticket", "create_github_issue"} <= tools.keys()
            assert set(tools["create_github_issue"].inputSchema["properties"]) == {"title", "body"}
            reply = await session.call_tool("create_github_issue", {"title": "Demo"})
            assert reply.isError and "RESOLVE_GITHUB_TOKEN" in reply.content[0].text
            assert "create_ticket" in {t.name for t in (await session.list_tools()).tools}

    asyncio.run(asyncio.wait_for(check(), timeout=30))
