"""Lazy optional model loading keeps /health independent from database/model readiness."""

import uuid

from fastapi import HTTPException
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from backend.core.config import get_settings
from backend.db.models import User, utcnow
from backend.domain import Role


def require_demo_mode():
    if not get_settings().demo_mode:
        raise HTTPException(503, "Only local demo mode is implemented")


def demo_user(session: Session) -> uuid.UUID:
    user_id = get_settings().demo_user_id
    session.execute(
        insert(User)
        .values(
            id=user_id,
            display_name="Synthetic Demo Employee",
            email="demo@example.com",
            role=Role.EMPLOYEE,
            created_at=utcnow(),
            synthetic=True,
        )
        .on_conflict_do_nothing(index_elements=[User.id])
    )
    return user_id


def get_knowledge_retriever():
    try:
        from backend.rag.retriever import get_retriever

        return get_retriever()
    except (ImportError, ValueError, RuntimeError):
        raise HTTPException(503, "Knowledge retrieval is unavailable; check local setup") from None
