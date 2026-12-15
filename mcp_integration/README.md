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

The server exposes two tools. Only `create_ticket` is approved for the website workflow.

### `create_ticket`

Inputs:

- `title`
- `description`
- `category`
- `priority`

The tool validates the ticket input, creates the ticket, assigns the appropriate support team, records the creation event, and commits the ticket to PostgreSQL.

### `create_github_issue`

An MCP client can supply a required `title` and optional `body`. The server
takes the destination exclusively from its environment and sends one
[GitHub Issues request](https://docs.github.com/en/rest/issues/issues#create-an-issue).
A confirmed response includes `executed`, `number` and `url`. This action is
external and can notify repository subscribers. Use synthetic content only.
No GitHub credentials are needed to start Resolve or create local tickets.

## GitHub issues in VS Code

1. Use an authorized **test repository** with Issues enabled. Create a short-lived
   [fine-grained token](https://github.com/settings/personal-access-tokens/new)
   for that repository alone. Grant **Issues → Read and write** and leave
   mandatory Metadata read access. No Contents write or admin permissions are needed.
2. From the project root on macOS or Linux, use Python 3.11+ to run
   `python3 -m venv .venv` and `.venv/bin/python -m pip install -e ".[dev,rag,agents]"`
   if the development environment is not already installed. On Windows, use
   `.venv/Scripts/python.exe` instead of `.venv/bin/python` in the local launch command.
3. For a credential-free discovery check, open the repository root in VS Code.
   Review [the workspace configuration](../.vscode/mcp.json), trust the workspace
   if appropriate, and click **Start** above `resolve`. VS Code launches the
   Python module over stdio. No separate HTTP listener or paid API key is needed.
   In Chat, open the tool picker and expand `resolve`. Check for both tool names.
   See [VS Code MCP setup](https://code.visualstudio.com/docs/agent-customization/mcp-servers).
4. For a live demo, supply `RESOLVE_GITHUB_REPOSITORY` and `RESOLVE_GITHUB_TOKEN`
   to the server process. One option is a **user-level** MCP configuration in
   VS Code. Copy the workspace server definition under a distinct name, disable
   the workspace entry, and add the following inside the copied server object.
   Keep this file and the token out of source control. Use a private, permission-
   restricted file outside the repository and substitute its absolute path.

   ```json
   "envFile": "/absolute/private/path/resolve-github.env"
   ```

   The file should contain two lines with the placeholders replaced locally.

   ```dotenv
   RESOLVE_GITHUB_REPOSITORY=OWNER/TEST-REPOSITORY
   RESOLVE_GITHUB_TOKEN=REPLACE_LOCALLY
   ```

   Alternatively, start a fresh VS Code process that inherits those two variables
   from a secret manager. The tool reads process variables, not Resolve's database
   settings. Restart the MCP server after changing credentials. Never paste a
   token into chat, a screenshot, or the tracked configuration.
5. Use an MCP-capable chat client with tool approval enabled. Ask it to
   **Use create_github_issue once to create an issue titled “Resolve demo – VPN
   disconnects” with body “Synthetic classroom example. No customer data.”**
   Review the destination and arguments before approval. Open the returned URL
   and verify the repository, issue number, title and body. Capture the tool
   picker, approved call with result, and GitHub issue page. Revoke the demo
   token when finished.

For a missing credential or HTTP 401, check the server environment and token expiry.
For 403 or 404, check access, organization approval, repository name and rate limits.
After a timeout or ambiguous response, inspect Issues before trying again to
avoid duplicates. The tool never retries automatically.

Run `.venv/bin/python -m pytest -q tests/unit/test_github_mcp.py` for SDK discovery,
mocked GitHub responses and failure cases. These tests never publish an issue.

## MCP Client

`client.py` launches the MCP server using the stdio transport and communicates with it using:

- `ClientSession`
- `StdioServerParameters`
- `stdio_client`

The client initializes an MCP session and invokes `create_ticket` using `session.call_tool()`.

This provides a real MCP protocol boundary rather than directly calling the ticket tool from the LangGraph agent.

## Verified MCP Behavior

MCP tool discovery was verified through a client/server session and returned:

`create_ticket` and `create_github_issue`.

End-to-end execution was also verified using a VPN support request.

The MCP server received a `CallToolRequest`, and LangGraph returned:

`trace = ['Intake', 'Workflow', 'MCP']`

`outcome = workflow_executed`

The resulting ticket was independently queried from PostgreSQL to confirm that the workflow persisted the ticket successfully.

## Package Naming

This directory is named `mcp_integration` rather than `mcp` to avoid shadowing the third-party `mcp` Python SDK.
