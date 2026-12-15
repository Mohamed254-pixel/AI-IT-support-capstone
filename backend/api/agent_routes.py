"""Stable HTTP boundary around the teammate-owned LangGraph and MCP services."""

from fastapi import APIRouter, Depends
from pydantic import ValidationError
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from backend.api.dependencies import require_demo_mode
from backend.api.errors import SupportServiceError
from backend.api.routes import detail
from backend.api.support_schemas import SupportReply, SupportRequest, SupportResult
from backend.db.models import Ticket
from backend.db.session import get_db

router = APIRouter(prefix="/api", dependencies=[Depends(require_demo_mode)])


def _contains(error: BaseException, kind: type[BaseException]) -> bool:
    if isinstance(error, kind):
        return True
    return isinstance(error, BaseExceptionGroup) and any(
        _contains(child, kind) for child in error.exceptions
    )


@router.post(
    "/support",
    response_model=SupportReply,
    tags=["agents"],
    responses={
        422: {"description": "Invalid request"},
        502: {"description": "Invalid upstream result or unverified ticket"},
        503: {"description": "Local support dependency unavailable"},
        504: {"description": "Upstream timeout; write outcome may be unknown"},
    },
)
def support(request: SupportRequest, db: Session = Depends(get_db)):
    try:
        from agents.service import get_graph
    except ImportError:
        raise SupportServiceError(
            503,
            "AGENT_DEPENDENCIES_UNAVAILABLE",
            "Install the backend agents extra and MCP dependency",
        ) from None
    try:
        # Preserve the original issue text; intent interpretation belongs to the AI developer.
        state = get_graph().invoke({"message": request.message})
    except Exception as error:
        if _contains(error, TimeoutError):
            raise SupportServiceError(
                504,
                "SUPPORT_TIMEOUT",
                "Support processing timed out. A ticket may have been written; "
                "check tickets before retrying.",
            ) from None
        if _contains(error, OSError):
            raise SupportServiceError(
                503,
                "SUPPORT_DEPENDENCY_UNAVAILABLE",
                "A local support dependency is unavailable. "
                "Check services and tickets before retrying.",
            ) from None
        raise SupportServiceError(
            502,
            "SUPPORT_EXECUTION_FAILED",
            "Support processing failed. A ticket may have been written; "
            "check tickets before retrying.",
        ) from None
    try:
        if not isinstance(state, dict):
            raise ValueError("Graph did not return a state dictionary")
        result = SupportResult.model_validate({k: v for k, v in state.items() if k != "message"})
    except (ValidationError, ValueError):
        raise SupportServiceError(
            502, "INVALID_SUPPORT_RESPONSE", "The support service returned an invalid response"
        ) from None
    if result.reason == "Knowledge retrieval unavailable":
        # Distinguish an infrastructure outage from a legitimate no-evidence escalation.
        raise SupportServiceError(
            503,
            "KNOWLEDGE_UNAVAILABLE",
            "Knowledge search is unavailable; check database and model setup",
        )
    if result.reason == (
        "Ticket automation is temporarily unavailable. "
        "No ticket was created. Please contact IT support."
    ):
        # PR #6 converts transport/tool exceptions into blocked handoffs. That is a
        # dependency outage, not a policy rejection or proof that no write occurred.
        raise SupportServiceError(
            503,
            "SUPPORT_DEPENDENCY_UNAVAILABLE",
            "Ticket automation is unavailable. A ticket may have been written; "
            "check tickets before retrying.",
        )
    verified = None
    if result.outcome == "workflow_executed":
        try:
            ticket = db.get(Ticket, result.handoff.result.ticket_id)
            if ticket is None:
                raise SupportServiceError(
                    502,
                    "WORKFLOW_DATABASE_MISMATCH",
                    "The tool reported creation, but the ticket is not visible "
                    "in the API database. "
                    "Check MCP database configuration and existing tickets before retrying.",
                )
            verified = detail(db, ticket)
        except SQLAlchemyError:
            raise SupportServiceError(
                503,
                "TICKET_VERIFICATION_UNAVAILABLE",
                "The tool reported creation, but database verification is unavailable. "
                "Check tickets before retrying.",
            ) from None
        if "Escalation" in result.trace and verified.status.value != "Escalated":
            raise SupportServiceError(
                502, "ESCALATION_UNVERIFIED", "Check ticket status before retrying escalation."
            )
        if not any(event.event_type == "created" for event in verified.events):
            raise SupportServiceError(
                502, "TICKET_HISTORY_INCOMPLETE", "The reported ticket has no stored creation event"
            )
    return SupportReply.model_validate({**result.model_dump(), "ticket": verified})
