"""API contracts for the local synthetic-data demo."""

import uuid
from typing import Annotated, Generic, TypeVar

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from backend.api.dependencies import demo_user, get_knowledge_retriever, require_demo_mode
from backend.db.models import Feedback, KnowledgeArticle, SystemLog, Ticket, TicketEvent, utcnow
from backend.db.session import get_db
from backend.domain import Category, Priority, Severity, TicketStatus, assigned_team
from backend.schemas import (
    ArticleRead,
    EventRead,
    FeedbackCreate,
    FeedbackRead,
    LogRead,
    Schema,
    SearchRequest,
    SearchResponse,
    TicketCreate,
    TicketDetail,
    TicketRead,
    TicketUpdate,
)

router = APIRouter(prefix="/api", dependencies=[Depends(require_demo_mode)])
DB = Annotated[Session, Depends(get_db)]
Limit = Annotated[int, Query(ge=1, le=100)]
Offset = Annotated[int, Query(ge=0)]
T = TypeVar("T")


class Page(Schema, Generic[T]):
    items: list[T]
    total: int
    limit: int
    offset: int


def paginate(session, statement, schema, limit, offset):
    total = session.scalar(select(func.count()).select_from(statement.order_by(None).subquery()))
    rows = session.scalars(statement.limit(limit).offset(offset)).all()
    return {
        "items": [schema.model_validate(row) for row in rows],
        "total": total,
        "limit": limit,
        "offset": offset,
    }


def ticket_or_404(session: Session, ticket_id: str, lock: bool = False) -> Ticket:
    query = select(Ticket).where(Ticket.id == ticket_id)
    if lock:
        query = query.with_for_update()
    ticket = session.scalar(query)
    if ticket is None:
        raise HTTPException(404, "Ticket not found")
    return ticket


def detail(session, ticket):
    events = session.scalars(
        select(TicketEvent)
        .where(TicketEvent.ticket_id == ticket.id)
        .order_by(
            TicketEvent.timestamp,
            TicketEvent.id,
        )
    )
    return TicketDetail(
        **TicketRead.model_validate(ticket).model_dump(),
        events=[EventRead.model_validate(event) for event in events],
    )


@router.get("/tickets", response_model=Page[TicketRead], tags=["tickets"])
def list_tickets(
    db: DB,
    limit: Limit = 20,
    offset: Offset = 0,
    q: str = Query("", max_length=200),
    status: TicketStatus | None = None,
    category: Category | None = None,
    priority: Priority | None = None,
):
    query = select(Ticket)
    if q.strip():
        term = "%" + q.strip().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"
        query = query.where(
            or_(
                Ticket.id.ilike(term, escape="\\"),
                Ticket.title.ilike(term, escape="\\"),
                Ticket.team.ilike(term, escape="\\"),
            )
        )
    for column, value in [
        (Ticket.status, status),
        (Ticket.category, category),
        (Ticket.priority, priority),
    ]:
        if value is not None:
            query = query.where(column == value)
    return paginate(
        db, query.order_by(Ticket.created_at.desc(), Ticket.id), TicketRead, limit, offset
    )


@router.get("/tickets/{ticket_id}", response_model=TicketDetail, tags=["tickets"])
def get_ticket(ticket_id: str, db: DB):
    return detail(db, ticket_or_404(db, ticket_id))


@router.post("/tickets", response_model=TicketDetail, status_code=201, tags=["tickets"])
def create_ticket(request: TicketCreate, db: DB):
    now = utcnow()
    ticket = Ticket(
        id=f"IT-{uuid.uuid4().hex}",
        user_id=demo_user(db),
        **request.model_dump(),
        status=TicketStatus.OPEN,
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
    return detail(db, ticket)


@router.patch("/tickets/{ticket_id}", response_model=TicketDetail, tags=["tickets"])
def update_ticket(ticket_id: str, request: TicketUpdate, db: DB):
    ticket = ticket_or_404(db, ticket_id, lock=True)
    old_status = ticket.status
    changes = {
        key: value
        for key, value in request.model_dump(exclude_unset=True).items()
        if getattr(ticket, key) != value
    }
    if changes:
        for key, value in changes.items():
            setattr(ticket, key, value)
        if "category" in changes:
            ticket.team = assigned_team(ticket.category)
        ticket.updated_at = utcnow()
        db.add(
            TicketEvent(
                ticket_id=ticket.id,
                previous_status=old_status,
                new_status=ticket.status,
                event_type="status_changed" if old_status != ticket.status else "updated",
                timestamp=ticket.updated_at,
            )
        )
        db.commit()
    return detail(db, ticket)


@router.get("/knowledge", response_model=Page[ArticleRead], tags=["knowledge"])
def list_articles(
    db: DB,
    limit: Limit = 20,
    offset: Offset = 0,
    q: str = Query("", max_length=200),
    category: Category | None = None,
):
    query = select(KnowledgeArticle).where(KnowledgeArticle.approved.is_(True))
    if q.strip():
        term = "%" + q.strip().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"
        query = query.where(
            or_(
                KnowledgeArticle.title.ilike(term, escape="\\"),
                KnowledgeArticle.summary.ilike(term, escape="\\"),
            )
        )
    if category:
        query = query.where(KnowledgeArticle.category == category)
    return paginate(db, query.order_by(KnowledgeArticle.id), ArticleRead, limit, offset)


@router.get("/knowledge/{article_id}", response_model=ArticleRead, tags=["knowledge"])
def get_article(article_id: str, db: DB):
    article = db.get(KnowledgeArticle, article_id)
    if article is None or not article.approved:
        raise HTTPException(404, "Knowledge article not found")
    return article


@router.post("/knowledge/search", response_model=SearchResponse, tags=["knowledge"])
def search_knowledge(request: SearchRequest, retriever=Depends(get_knowledge_retriever)):
    from backend.rag.config import MODEL_NAME

    try:
        hits = retriever.search(request.query, request.top_k, request.category)
    except ValueError:
        raise HTTPException(422, "Query exceeds embedding model limits") from None
    except (OSError, RuntimeError):
        raise HTTPException(503, "Embedding model or retrieval service is unavailable") from None
    return SearchResponse(results=hits, embedding_model=MODEL_NAME)


@router.get("/logs", response_model=Page[LogRead], tags=["logs"])
def list_logs(
    db: DB,
    limit: Limit = 20,
    offset: Offset = 0,
    service: str | None = Query(None, max_length=80),
    severity: Severity | None = None,
):
    query = select(SystemLog)
    if service:
        query = query.where(SystemLog.service == service)
    if severity:
        query = query.where(SystemLog.severity == severity)
    return paginate(
        db, query.order_by(SystemLog.timestamp.desc(), SystemLog.id), LogRead, limit, offset
    )


@router.post("/feedback", response_model=FeedbackRead, status_code=201, tags=["feedback"])
def create_feedback(request: FeedbackCreate, db: DB):
    if request.ticket_id:
        ticket_or_404(db, request.ticket_id)
    feedback = Feedback(**request.model_dump())
    db.add(feedback)
    db.commit()
    db.refresh(feedback)
    return feedback


@router.get("/dashboard/metrics", tags=["dashboard"])
def dashboard_metrics(db: DB):
    counts = dict(db.execute(select(Ticket.status, func.count()).group_by(Ticket.status)).all())
    return {
        "totalTickets": sum(counts.values()),
        "openTickets": counts.get(TicketStatus.OPEN, 0),
        "inProgressTickets": counts.get(TicketStatus.IN_PROGRESS, 0),
        "resolvedTickets": counts.get(TicketStatus.RESOLVED, 0),
        "escalatedTickets": counts.get(TicketStatus.ESCALATED, 0),
        "knowledgeArticles": db.scalar(
            select(func.count())
            .select_from(KnowledgeArticle)
            .where(KnowledgeArticle.approved.is_(True))
        ),
        "systemLogs": db.scalar(select(func.count()).select_from(SystemLog)),
        "dataScope": "local-demo",
        "measuredFromDatabase": True,
    }
