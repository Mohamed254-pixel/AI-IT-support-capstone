"""Approved workflow execution for IT support automation."""

from collections.abc import Callable

from backend.domain import Category, Priority

CreateTicket = Callable[[str, str, str, str], dict]


class WorkflowExecutor:
    """Execute only approved IT support workflows."""

    def __init__(self, create_ticket: CreateTicket):
        self.create_ticket = create_ticket

    def execute(
        self,
        action: str,
        message: str,
        category: Category | None,
        priority: Priority,
    ) -> dict:
        if action != "create_ticket":
            return {
                "action": action,
                "executed": False,
                "reason": "Workflow action is not approved for automatic execution.",
            }

        if category is None:
            return {
                "action": action,
                "executed": False,
                "reason": "A recognized IT support category is required.",
            }

        title = self._ticket_title(message, category)

        result = self.create_ticket(
            title,
            message,
            category.value,
            priority.value,
        )

        return {
            "action": action,
            "executed": True,
            "requires_authorization": False,
            "result": result,
        }

    @staticmethod
    def _ticket_title(message: str, category: Category) -> str:
        cleaned = " ".join(message.split())

        if len(cleaned) > 90:
            cleaned = cleaned[:87].rstrip() + "..."

        return f"{category.value}: {cleaned}"
