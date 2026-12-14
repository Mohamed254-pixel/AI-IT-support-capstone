# Workflow Automation

This directory contains the approved IT support workflow execution layer for the Resolve multi-agent support system.

## Purpose

The workflow layer separates agent decision-making from actions that change system state. The LangGraph Workflow Agent determines which action is requested, while `WorkflowExecutor` decides whether that action is approved for automatic execution.

This design prevents the AI agent from receiving unrestricted access to backend operations.

## Implemented Workflow

### Automated Ticket Creation

The implemented workflow converts an approved IT support request into a persistent support ticket.

Example:

`Create a ticket for my VPN disconnecting.`

Execution flow:

1. The Intake Agent classifies the request and identifies the support category.
2. LangGraph routes the request to the Workflow Agent.
3. The Workflow Agent selects the `create_ticket` action.
4. `WorkflowExecutor` verifies that the action is approved.
5. The workflow invokes the ticket capability through the MCP client.
6. The MCP server executes the `create_ticket` tool.
7. The ticket is persisted in PostgreSQL.
8. The created ticket ID and assigned support team are returned to the user.

The resulting agent trace is:

`Intake -> Workflow -> MCP`

## Safety Boundary

Only explicitly approved workflow actions execute automatically.

Unsupported or sensitive actions are blocked. For example, a password-reset request is classified as `identity_verification_required` and is not automatically executed.

Ticket creation also requires a recognized IT support category before the MCP tool can be called.

## Testing

Automated tests cover:

- Successful approved ticket workflow execution
- Blocking unsupported workflow actions
- Requiring a recognized support category
- LangGraph routing into the workflow
- LangGraph handling of blocked password-reset automation

The workflow tests use injected test doubles so normal unit tests do not create real database tickets.