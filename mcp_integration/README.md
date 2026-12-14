# Model Context Protocol Integration

This directory contains the Model Context Protocol (MCP) integration for approved IT support automation.

The implementation uses the official Python MCP SDK and communicates through an actual MCP client/server session.

## Architecture

The MCP execution path is:

`LangGraph -> Workflow Agent -> WorkflowExecutor -> MCP ClientSession -> MCP Server -> create_ticket -> PostgreSQL`

The workflow does not directly invoke the database operation from the agent.

## MCP Server

`server.py` defines a `FastMCP` server named:

`Resolve IT Support`

The server currently exposes the approved tool:

### `create_ticket`

Inputs:

- `title`
- `description`
- `category`
- `priority`

The tool validates the ticket input, creates the ticket, assigns the appropriate support team, records the creation event, and commits the ticket to PostgreSQL.

## MCP Client

`client.py` launches the MCP server using the stdio transport and communicates with it using:

- `ClientSession`
- `StdioServerParameters`
- `stdio_client`

The client initializes an MCP session and invokes `create_ticket` using `session.call_tool()`.

This provides a real MCP protocol boundary rather than directly calling the ticket tool from the LangGraph agent.

## Verified MCP Behavior

MCP tool discovery was verified through a client/server session and returned:

`['create_ticket']`

End-to-end execution was also verified using a VPN support request.

The MCP server received a `CallToolRequest`, and LangGraph returned:

`trace = ['Intake', 'Workflow', 'MCP']`

`outcome = workflow_executed`

The resulting ticket was independently queried from PostgreSQL to confirm that the workflow persisted the ticket successfully.

## Package Naming

This directory is named `mcp_integration` rather than `mcp` to avoid shadowing the third-party `mcp` Python SDK.
