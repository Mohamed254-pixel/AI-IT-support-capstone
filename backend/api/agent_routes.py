"""Stateless local demo contract for the frontend and workflow owners."""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from pydantic import StringConstraints

from backend.api.dependencies import require_demo_mode
from backend.domain import Category, Priority
from backend.schemas import Schema, SearchHit

router = APIRouter(prefix="/api", dependencies=[Depends(require_demo_mode)])


class SupportRequest(Schema):
    message: Annotated[str, StringConstraints(strip_whitespace=True, min_length=3, max_length=1000)]


class SupportReply(Schema):
    category: Category | None = None
    priority: Priority
    intent: str
    trace: list[str]
    sources: list[SearchHit] = []
    answer: str
    outcome: str
    reason: str | None = None
    handoff: dict | None = None
    mode: str | None = None


@router.post("/support", response_model=SupportReply, tags=["agents"])
def support(request: SupportRequest):
    try:
        from agents.service import get_graph
    except ImportError:
        raise HTTPException(
            503, "Agent dependencies unavailable; install the agents extra"
        ) from None
    result = get_graph().invoke({"message": request.message})
    return SupportReply.model_validate({k: v for k, v in result.items() if k != "message"})
