"""Public support API contract, independent from teammate-owned graph implementation."""

import math
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator

from backend.domain import Category, Priority, TicketStatus
from backend.schemas import Schema, SearchHit, TicketDetail

NonBlank = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1)]
AgentStep = Literal["Intake", "Knowledge", "Workflow", "Escalation", "MCP"]


class SupportRequest(Schema):
    message: Annotated[str, StringConstraints(strip_whitespace=True, min_length=3, max_length=1000)]


class ToolContract(BaseModel):
    # Preserve Santos's existing nested snake_case keys. Top-level REST fields stay camelCase.
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class CreatedTicketResult(ToolContract):
    ticket_id: Annotated[NonBlank, Field(max_length=48)]
    title: NonBlank
    category: Category
    priority: Priority
    status: TicketStatus
    team: NonBlank
    executed: Literal[True]


class ExecutedHandoff(ToolContract):
    action: Literal["create_ticket"]
    executed: Literal[True]
    requires_authorization: Literal[False]
    result: CreatedTicketResult


class PendingHandoff(ToolContract):
    action: NonBlank
    executed: Literal[False]
    requires_authorization: Literal[True]
    team: NonBlank | None = None


class BlockedHandoff(ToolContract):
    action: NonBlank
    executed: Literal[False]
    reason: NonBlank


class SupportResult(Schema):
    category: Category | None = None
    priority: Priority
    intent: Literal["knowledge", "workflow", "escalate"]
    trace: Annotated[list[AgentStep], Field(min_length=1, max_length=16)]
    sources: list[SearchHit] = Field(default_factory=list)
    answer: NonBlank
    outcome: Literal[
        "guidance",
        "workflow_executed",
        "workflow_blocked",
        "workflow_pending",
        "escalation_pending",
    ]
    reason: str | None = None
    handoff: ExecutedHandoff | PendingHandoff | BlockedHandoff | None = None
    mode: Literal["extractive", "generated", "extractive_fallback"] | None = None

    @model_validator(mode="after")
    def coherent_result(self):
        if self.trace[0] != "Intake":
            raise ValueError("Support traces start with Intake")
        if any(
            not math.isfinite(hit.distance) or not 0 <= hit.distance <= 2 for hit in self.sources
        ):
            raise ValueError("Source cosine distances must be finite and in range")
        if self.outcome == "guidance":
            if (
                self.intent != "knowledge"
                or not self.sources
                or self.mode is None
                or self.handoff is not None
                or "Knowledge" not in self.trace
            ):
                raise ValueError("Guidance requires evidence, mode, and a Knowledge trace")
        else:
            if self.mode is not None or self.sources:
                raise ValueError("Handoffs do not claim generated guidance")
            if self.outcome == "workflow_executed":
                if (
                    self.intent != "workflow"
                    or not isinstance(self.handoff, ExecutedHandoff)
                    or "Workflow" not in self.trace
                    or "MCP" not in self.trace
                ):
                    raise ValueError(
                        "Executed workflow requires a typed tool receipt and MCP trace"
                    )
            elif self.outcome == "workflow_blocked":
                if (
                    self.intent != "workflow"
                    or not isinstance(self.handoff, BlockedHandoff)
                    or "Workflow" not in self.trace
                ):
                    raise ValueError("Blocked workflow requires a reason and unexecuted handoff")
            elif not isinstance(self.handoff, PendingHandoff):
                raise ValueError("Pending outcomes must not claim execution")
            elif self.outcome == "workflow_pending" and (
                self.intent != "workflow" or "Workflow" not in self.trace
            ):
                raise ValueError("Pending workflows require a Workflow trace")
            elif self.outcome == "escalation_pending" and "Escalation" not in self.trace:
                raise ValueError("Pending escalation requires an Escalation trace")
        return self


class SupportReply(SupportResult):
    # Enriched only by FastAPI after checking its own database; never trusted from graph output.
    ticket: TicketDetail | None = None

    @model_validator(mode="after")
    def verified_ticket(self):
        if self.outcome == "workflow_executed":
            if self.ticket is None or self.ticket.id != self.handoff.result.ticket_id:
                raise ValueError("Workflow success requires a database-verified ticket")
        elif self.ticket is not None:
            raise ValueError("Only an executed workflow includes a verified ticket")
        return self
