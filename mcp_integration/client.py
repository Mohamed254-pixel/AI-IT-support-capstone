"""MCP client adapter for approved IT support automation."""

import asyncio
import sys

from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client


async def _create_ticket(
    title: str,
    description: str,
    category: str,
    priority: str,
) -> dict:
    server = StdioServerParameters(
        command=sys.executable,
        args=["-m", "mcp_integration.server"],
    )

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
                },
            )

            if result.isError:
                raise RuntimeError("MCP create_ticket tool failed")

            if result.structuredContent:
                return result.structuredContent

            if result.content:
                first = result.content[0]
                text = getattr(first, "text", None)

                if text:
                    import json

                    return json.loads(text)

            raise RuntimeError("MCP create_ticket returned no usable result")


def create_ticket_via_mcp(
    title: str,
    description: str,
    category: str,
    priority: str,
) -> dict:
    """Create a ticket through an actual MCP client/server session."""

    return asyncio.run(
        _create_ticket(
            title=title,
            description=description,
            category=category,
            priority=priority,
        )
    )
