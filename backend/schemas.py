"""Typed HTTP contracts and reusable synthetic-data validators."""

import uuid
from datetime import UTC, datetime
from typing import Annotated, Literal

from pydantic import (
    BaseModel,
    ConfigDict,
    EmailStr,
    Field,
    StringConstraints,
    field_validator,
    model_validator,
)
from pydantic.alias_generators import to_camel

from backend.domain import Category, Outcome, Priority, Role, Severity, TicketStatus

NonBlank = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1)]


class Schema(BaseModel):
    model_config = ConfigDict(
        alias_generator=to_camel,
        populate_by_name=True,
        from_attributes=True,
        extra="forbid",
        str_strip_whitespace=True,
    )


class TicketCreate(Schema):
    title: Annotated[str, StringConstraints(strip_whitespace=True, min_length=3, max_length=120)]
    description: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=5, max_length=5000)
    ]
    category: Category
    priority: Priority = Priority.MEDIUM


class TicketUpdate(Schema):
    title: (
        Annotated[str, StringConstraints(strip_whitespace=True, min_length=3, max_length=120)]
        | None
    ) = None
    description: (
        Annotated[str, StringConstraints(strip_whitespace=True, min_length=5, max_length=5000)]
        | None
    ) = None
    category: Category | None = None
    priority: Priority | None = None
    status: TicketStatus | None = None

    @model_validator(mode="after")
    def no_null_updates(self):
        if not self.model_fields_set or any(
            getattr(self, key) is None for key in self.model_fields_set
        ):
            raise ValueError("Provide at least one non-null update field")
        return self


class TicketRead(TicketCreate):
    id: str
    user_id: uuid.UUID
    status: TicketStatus
    team: str
    created_at: datetime
    updated_at: datetime
    synthetic: bool


class EventRead(Schema):
    id: uuid.UUID
    ticket_id: str
    previous_status: TicketStatus | None
    new_status: TicketStatus
    event_type: str
    timestamp: datetime


class TicketDetail(TicketRead):
    events: list[EventRead]


class LogRead(Schema):
    id: str
    service: str
    severity: Severity
    error_code: str | None
    description: str
    timestamp: datetime
    synthetic: bool


class ArticleRead(Schema):
    id: str
    title: str
    category: Category
    summary: str
    content: str
    steps: list[str]
    source_reference: str
    read_minutes: int
    updated_at: datetime
    approved: bool
    synthetic: bool


class FeedbackCreate(Schema):
    ticket_id: Annotated[str, StringConstraints(min_length=1, max_length=48)] | None = None
    interaction_ref: (
        Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
        | None
    ) = None
    rating: Annotated[int, Field(strict=True, ge=1, le=5)]
    resolution_outcome: Outcome

    @model_validator(mode="after")
    def require_reference(self):
        if not self.ticket_id and not self.interaction_ref:
            raise ValueError("A ticketId or interactionRef is required")
        return self


class FeedbackRead(FeedbackCreate):
    id: uuid.UUID
    timestamp: datetime


class SearchRequest(Schema):
    query: Annotated[str, StringConstraints(strip_whitespace=True, min_length=3, max_length=2000)]
    top_k: int = Field(default=3, ge=1, le=10)
    category: Category | None = None


class SearchHit(Schema):
    article_steps: list[str] = Field(default_factory=list, exclude=True)
    chunk_id: str
    document_id: str
    title: str
    text: str
    source_reference: str
    category: Category
    distance: float
    distance_metric: Literal["cosine"] = "cosine"


class SearchResponse(Schema):
    results: list[SearchHit]
    retrieval_only: Literal[True] = True
    embedding_model: str


def valid_utc(value: datetime) -> datetime:
    if value.tzinfo is None or value.utcoffset() is None:
        raise ValueError("Timezone-aware timestamps are required")
    if value > datetime.now(UTC):
        raise ValueError("Future timestamps are not valid for imported records")
    if value.year < 2020:
        raise ValueError("Timestamp precedes supported dataset range")
    return value.astimezone(UTC)


class SyntheticUser(Schema):
    id: uuid.UUID
    display_name: Annotated[NonBlank, Field(max_length=80)]
    email: EmailStr
    role: Role
    created_at: datetime
    synthetic: Literal[True]
    _utc = field_validator("created_at")(valid_utc)

    @field_validator("email")
    @classmethod
    def fictional_email(cls, value):
        if not str(value).endswith("@example.com"):
            raise ValueError("Synthetic employees must use example.com addresses")
        return str(value).lower()


class SyntheticTicket(TicketRead):
    id: Annotated[str, StringConstraints(pattern=r"^IT-SYN-\d{4}$")]
    synthetic: Literal[True]
    _utc = field_validator("created_at", "updated_at")(valid_utc)

    @model_validator(mode="after")
    def ordered_times(self):
        if self.updated_at < self.created_at:
            raise ValueError("updatedAt must not precede createdAt")
        return self


class SyntheticLog(LogRead):
    id: Annotated[str, StringConstraints(pattern=r"^LOG-SYN-\d{4}$")]
    service: Annotated[NonBlank, Field(max_length=80)]
    description: Annotated[NonBlank, Field(max_length=2000)]
    error_code: Annotated[str, Field(max_length=50)] | None
    synthetic: Literal[True]
    _utc = field_validator("timestamp")(valid_utc)


class SyntheticArticle(ArticleRead):
    id: Annotated[str, StringConstraints(pattern=r"^kb-[a-z0-9-]+$")]
    title: Annotated[NonBlank, Field(max_length=180)]
    summary: Annotated[NonBlank, Field(max_length=500)]
    content: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=50, max_length=50000)
    ]
    steps: Annotated[list[NonBlank], Field(min_length=1, max_length=20)]
    source_reference: Annotated[
        str, StringConstraints(pattern=r"^synthetic://knowledge/[a-z0-9-]+$")
    ]
    read_minutes: int = Field(ge=1, le=60)
    synthetic: Literal[True]
    _utc = field_validator("updated_at")(valid_utc)


class EvaluationScenario(Schema):
    id: Annotated[str, StringConstraints(pattern=r"^EVAL-\d{3}$")]
    query: NonBlank
    relevant_document_ids: Annotated[list[NonBlank], Field(min_length=1)]
    synthetic: Literal[True]
