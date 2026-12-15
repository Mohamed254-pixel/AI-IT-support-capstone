"""MCP client adapter for approved IT support automation."""

import asyncio
import json
import os
import sys

from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client

from backend.core.config import get_settings


class MCPToolError(RuntimeError):
    """Raised when an MCP tool cannot complete an approved workflow."""


async def _create_ticket(
    title: str,
    description: str,
    category: str,
    priority: str,
    *,
    escalated: bool = False,
) -> dict:
    settings = get_settings()

    # Explicitly give the MCP subprocess the same database configuration
    # used by the backend process.
    server_env = os.environ.copy()
    server_env["DATABASE_URL"] = str(settings.database_url)

    server = StdioServerParameters(
        command=sys.executable,
        args=["-m", "mcp_integration.server"],
        env=server_env,
    )

    try:
        async with stdio_client(server) as (read, write):
            async with ClientSession(read, write) as session:
                await session.initialize()

                result = await session.call_tool(
                    "create_ticket",
                    arguments={
                        "title": title,
                        "description": description,
                        "category": category,
                        "priority": priority,
                        **({"escalated": True} if escalated else {}),
                    },
                )

                if result.isError:
                    raise MCPToolError("MCP create_ticket tool reported an error")

                if result.structuredContent:
                    payload = result.structuredContent
                elif result.content:
                    text = getattr(result.content[0], "text", None)
                    if not text:
                        raise MCPToolError("MCP create_ticket returned no text result")
                    payload = json.loads(text)
                else:
                    raise MCPToolError("MCP create_ticket returned no usable result")

                if not isinstance(payload, dict):
                    raise MCPToolError("MCP create_ticket returned an invalid result")

                if not payload.get("executed") or not payload.get("ticket_id"):
                    raise MCPToolError("MCP did not confirm ticket creation")

                return payload

    except MCPToolError:
        raise
    except Exception as exc:
        raise MCPToolError("MCP ticket automation is unavailable") from exc


def create_ticket_via_mcp(
    title: str,
    description: str,
    category: str,
    priority: str,
    *,
    escalated: bool = False,
) -> dict:
    """Create a ticket through an MCP client/server session."""

    try:
        return asyncio.run(
            _create_ticket(
                title=title,
                description=description,
                category=category,
                priority=priority,
                escalated=escalated,
            )
        )
    except MCPToolError:
        raise
    except Exception as exc:
        raise MCPToolError("MCP ticket automation failed") from exc
