"""A single outbound action scoped to the operator's configured GitHub repository."""

import os
import re

import httpx
from mcp.server.fastmcp.exceptions import ToolError


def create_github_issue(title: str, body: str = "") -> dict:
    """Publish one issue in the configured GitHub repository only on explicit user request."""
    repo = os.getenv("RESOLVE_GITHUB_REPOSITORY", "").strip()
    token = os.getenv("RESOLVE_GITHUB_TOKEN", "").strip()
    if not re.fullmatch(r"[A-Za-z0-9-]+/[A-Za-z0-9_.-]+", repo) or repo.split("/")[1] in {
        ".",
        "..",
    }:
        raise ToolError("Set RESOLVE_GITHUB_REPOSITORY to the authorized owner/repository.")
    if not token or not token.isascii() or not token.isprintable():
        raise ToolError("Set a valid RESOLVE_GITHUB_TOKEN for the MCP server.")
    if not title.strip():
        raise ToolError("An issue title is required.")

    uncertain = "Creation unconfirmed. Check GitHub Issues before retrying."
    try:
        response = httpx.post(
            f"https://api.github.com/repos/{repo}/issues",
            headers={
                "Authorization": f"Bearer {token}",
                "Accept": "application/vnd.github+json",
            },
            json={"title": title.strip(), "body": body},
            timeout=10,
            follow_redirects=False,
        )
    except (httpx.HTTPError, ValueError):
        raise ToolError(uncertain) from None

    if response.status_code != 201:
        message = {
            401: "GitHub rejected the credential.",
            403: "Check Issues write permission, organization policy and rate limits.",
            404: "Check the configured repository name and token access.",
            410: "Issues are disabled for this repository.",
            422: "GitHub rejected the issue details.",
            429: "GitHub rate limit reached.",
        }.get(response.status_code, uncertain)
        raise ToolError(f"GitHub HTTP {response.status_code}. {message}")
    try:
        data = response.json()
    except ValueError:
        raise ToolError(uncertain) from None
    number = data.get("number") if isinstance(data, dict) else None
    if type(number) is not int or number < 1:
        raise ToolError(uncertain)
    url = f"https://github.com/{repo}/issues/{number}"
    if str(data.get("html_url")).lower() != url.lower():
        raise ToolError(uncertain)
    return {"executed": True, "number": number, "url": url}
