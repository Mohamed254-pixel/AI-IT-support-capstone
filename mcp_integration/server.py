"""MCP server exposing approved IT support automation tools."""

import uuid

from mcp.server.fastmcp import FastMCP
from sqlalchemy.orm import Session

from backend.api.dependencies import demo_user
from backend.db.models import Ticket, TicketEvent, utcnow
from backend.db.session import get_engine
from backend.domain import Category, Priority, TicketStatus, assigned_team
from backend.schemas import TicketCreate
from mcp_integration.github import create_github_issue

mcp = FastMCP("Resolve IT Support")
mcp.add_tool(create_github_issue)


@mcp.tool()
def create_ticket(
    title: str,
    description: str,
    category: str,
    priority: str = "Medium",
    escalated: bool = False,
) -> dict:
    """Create a persistent IT support ticket in the approved local ticket system."""

    request = TicketCreate(
        title=title,
        description=description,
        category=Category(category),
        priority=Priority(priority),
    )

    with Session(get_engine()) as db:
        now = utcnow()

        ticket = Ticket(
            id=f"IT-{uuid.uuid4().hex}",
            user_id=demo_user(db),
            **request.model_dump(),
            status=TicketStatus.ESCALATED if escalated else TicketStatus.OPEN,
            team=assigned_team(request.category),
            created_at=now,
            updated_at=now,
            synthetic=True,
        )

        db.add(ticket)
        db.flush()

        db.add(
            TicketEvent(
                ticket_id=ticket.id,
                previous_status=None,
                new_status=ticket.status,
                event_type="created",
                timestamp=now,
            )
        )

        db.commit()
        db.refresh(ticket)

        return {
            "ticket_id": ticket.id,
            "title": ticket.title,
            "category": ticket.category.value,
            "priority": ticket.priority.value,
            "status": ticket.status.value,
            "team": ticket.team,
            "executed": True,
        }


if __name__ == "__main__":
    mcp.run()
