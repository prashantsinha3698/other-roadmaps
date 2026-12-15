---
title: Building MCP servers with Python and TypeScript
article: "Build a CRM Server for AI Agents: Read Freely, Write Only With a Yes"
description: One mock CRM as an MCP server in Python and TypeScript, with tests, confirmation before every change, sign-in and deployment.
phase: 3
level: intermediate
minutes: 480
requires: [mcp-fundamentals]
why: A server is where an agent meets your company's data. This chapter builds one that's useful and that can't change anything without a person noticing.
objectives:
  - "Build the same server with both official SDKs"
  - "Offer tools, a resource and a prompt"
  - "Ask the user before a change, and handle a no"
  - "Test without a model, and deploy with sign-in"
outcome: You have a tested CRM server that works in an MCP host, with reading and writing clearly separated.
topics: [Python MCP SDK, TypeScript MCP SDK, Project setup, Tool definitions, Resource definitions, Prompt definitions, Schemas, Validation, MCP clients, MCP Inspector, Deployment, Authentication, Secure tool execution]
related:
  - { to: "project:python-mcp-server", why: "The complete project, with a database and sign-in." }
  - { to: "chapter:mcp-fundamentals", why: "What these SDKs send and receive." }
versions: Python 3.15, mcp 2.3, @modelcontextprotocol/server 2.5
checked: 2026-12-15
exercise:
  title: A mock CRM server
  goal: "Build the server from this chapter, extend it, and connect it to a real host."
  steps:
    - "Choose Python or TypeScript. Get the server from this chapter running, and open it in the Inspector."
    - "Add a reading tool: the open deals of one account, at most 20."
    - "Add a writing tool: create a follow-up task. Ask for confirmation, and make it safe to repeat."
    - "Write tests for yes, no and wrong input."
    - "Connect it to a host, and ask for something that needs two tools."
    - "Say no to a change. Does the agent accept that?"
  expected: "All tests pass, and no record changes without a confirmation."
  hints:
    - "In the confirmation, show values from the CRM and not from the arguments alone."
    - "If the host doesn't show a confirmation, check whether it supports elicitation."
  checklist:
    - "Reading and writing are separate tools"
    - "A no leaves the data unchanged, and there's a test for it"
    - "Errors tell the model what to do next"
    - "Nothing is printed to standard output"
  challenge: "Write the server in the other language as well, and run the same test cases against both."
---

We're building a small CRM server with invented data: accounts, deals and stages. An agent may look up anything. If it wants to move a deal to another stage, a person has to say yes first.

## Plan before you write code

| Tool | Reads or writes | Confirmation |
|---|---|---|
| `search_deals` | Reads | No |
| `get_deal` | Reads | No |
| `move_deal` | **Writes** | **Yes, each time** |

Plus a resource with the allowed stages, and a prompt that prepares a customer meeting.

There's no `update_record(table, id, fields)`. It would be a single tool for everything, and nobody could give a sensible confirmation for it.

Before you decide on tools, write down ten questions and tasks in the words that people would use: “What's open with Harbour Café?”, “The Kite School deal is dead.” Then play them through on paper. Which tool would the agent need first, and which after that? If a simple question needs four calls, the tools are cut too small. If a tool needs a page of explanation, it does too much.

**Tool or resource?** Use a tool when the model should decide to fetch something while it's working. Use a resource for something that a person or the application attaches, such as a fixed list or a document. Many hosts support tools much better than resources. So if something is essential for the work, don't offer it *only* as a resource.

## The Python version

```bash
uv init crm-server && cd crm-server && uv add "mcp[cli]"
```

```python title="crm.py"
"""The mock CRM. It knows nothing about MCP, so you can replace it with a real one."""
from dataclasses import dataclass

STAGES = ["new", "qualified", "proposal", "won", "lost"]


@dataclass
class Deal:
    id: str
    account: str
    amount: int
    stage: str


DEALS = {
    "D1": Deal("D1", "Harbour Café", 12_000, "proposal"),
    "D2": Deal("D2", "Kite School", 4_500, "new"),
    "D3": Deal("D3", "Harbour Books", 30_000, "qualified"),
}
```

```python title="server.py"
from typing import Annotated, Any, Literal

from mcp.server import MCPServer
from mcp.server.mcpserver import AcceptedElicitation, Elicit, ElicitationResult, Resolve
from mcp.server.mcpserver.exceptions import ToolError
from mcp.types import ToolAnnotations
from pydantic import BaseModel, Field

from crm import DEALS, STAGES, Deal

READS = ToolAnnotations(read_only_hint=True)
WRITES = ToolAnnotations(read_only_hint=False, destructive_hint=True, idempotent_hint=True)
Stage = Literal["new", "qualified", "proposal", "won", "lost"]

mcp = MCPServer("mock-crm", instructions="A CRM with test data. Find the deal's id before changing anything.")


def find(deal_id: str) -> Deal:
    deal = DEALS.get(deal_id.upper())
    if deal is None:
        raise ToolError(f"No deal '{deal_id}'. Use search_deals to find the id.")
    return deal


@mcp.tool(annotations=READS)
def search_deals(
    text: Annotated[str, Field(description="Part of the account's name")] = "",
    stage: Stage | None = None,
    limit: Annotated[int, Field(ge=1, le=20)] = 10,
) -> list[dict[str, Any]]:
    """Find deals by account name, stage or both. Returns id, account and stage, at most 20."""
    hits = [
        deal for deal in DEALS.values()
        if text.lower() in deal.account.lower() and stage in (None, deal.stage)
    ]
    return [{"id": d.id, "account": d.account, "stage": d.stage} for d in hits[:limit]]


@mcp.tool(annotations=READS)
def get_deal(deal_id: str) -> dict[str, Any]:
    """Read one deal in full. Get the id from search_deals."""
    return vars(find(deal_id))


class Confirmation(BaseModel):
    confirm: bool = Field(description="Make this change?")


def ask_first(deal_id: str, stage: Stage) -> Elicit[Confirmation]:
    deal = find(deal_id)                       # the facts come from the CRM, not from the model
    return Elicit(
        f"Move {deal.account} ({deal.id}, {deal.amount:,}) from '{deal.stage}' to '{stage}'?",
        Confirmation,
    )


@mcp.tool(annotations=WRITES)
def move_deal(
    deal_id: str,
    stage: Stage,
    answer: Annotated[ElicitationResult[Confirmation], Resolve(ask_first)],
) -> str:
    """Move a deal to another stage. The user is asked to confirm each time."""
    if not (isinstance(answer, AcceptedElicitation) and answer.data.confirm):
        return "The user said no. Nothing was changed. Don't ask again unless they bring it up."
    deal = find(deal_id)
    deal.stage = stage
    return f"{deal.id} is now in '{stage}'."


@mcp.resource("crm://stages")
def stages() -> str:
    """All pipeline stages, in order."""
    return "\n".join(STAGES)


@mcp.prompt()
def prepare_meeting(account: str) -> str:
    """Prepare a meeting with a customer."""
    return f"Find all deals for {account}. Summarise where each one stands, and suggest three questions to ask."


if __name__ == "__main__":
    mcp.run()
```

The interesting part is `move_deal`. Its third parameter, `answer`, isn't in the tool's schema, so the model neither sees it nor can fill it in. The SDK runs `ask_first`, sends the question to the user through the host, and passes on the answer. The model can ask for the change, but it can't confirm it.

If a host can't show such questions, the call fails with an error. That's the safe direction.

Three other details are easy to overlook:

- **The business logic knows nothing about MCP.** `crm.py` could be used by a website tomorrow. You can test it without a client, and you can replace it without touching the tools.
- **`Literal` does more than a check.** The allowed stages appear in the schema, so the model sees them and rarely guesses. If it does, the SDK refuses the call before your code runs.
- **Search returns short rows.** The amount is missing there on purpose. If the model needs it, it calls `get_deal`. With ten thousand deals, you'll be glad of the limit.

## Test it without a model

```python title="test_server.py" test
import asyncio
from dataclasses import replace

import pytest
from mcp import Client
from mcp.types import ElicitResult

import crm
import server


@pytest.fixture(autouse=True)
def fresh_data(monkeypatch):
    for key, deal in crm.DEALS.items():
        monkeypatch.setitem(crm.DEALS, key, replace(deal))


def call(tool, answer=None, **args):
    asked = []

    async def respond(context, params):
        asked.append(params.message)
        if answer is None:
            return ElicitResult(action="decline")
        return ElicitResult(action="accept", content={"confirm": answer})

    async def go():
        async with Client(server.mcp, elicitation_callback=respond) as client:
            return await client.call_tool(tool, args)

    return asyncio.run(go()), asked


def test_search_returns_short_rows():
    result, asked = call("search_deals", text="harbour", stage="proposal")
    rows = result.structured_content["result"]
    assert rows == [{"id": "D1", "account": "Harbour Café", "stage": "proposal"}]
    assert asked == []


def test_a_yes_changes_the_deal_and_the_question_shows_the_facts():
    result, asked = call("move_deal", answer=True, deal_id="D1", stage="won")
    assert crm.DEALS["D1"].stage == "won"
    assert asked == ["Move Harbour Café (D1, 12,000) from 'proposal' to 'won'?"]


@pytest.mark.parametrize("answer", [False, None])
def test_a_no_changes_nothing(answer):
    result, _ = call("move_deal", answer=answer, deal_id="D1", stage="won")
    assert "Nothing was changed" in result.content[0].text
    assert crm.DEALS["D1"].stage == "proposal"


def test_wrong_input_is_explained():
    unknown, asked = call("move_deal", answer=True, deal_id="D9", stage="won")
    assert unknown.is_error and "search_deals" in unknown.content[0].text
    assert asked == []
    bad_stage, _ = call("move_deal", answer=True, deal_id="D1", stage="closed")
    assert bad_stage.is_error


def test_the_model_cannot_confirm_for_the_user():
    async def schema():
        async with Client(server.mcp) as client:
            tools = (await client.list_tools()).tools
            return next(tool for tool in tools if tool.name == "move_deal").input_schema

    assert set(asyncio.run(schema())["properties"]) == {"deal_id", "stage"}
```

Then open the **Inspector**, and try everything by hand, including wrong input:

```bash
uv run mcp dev server.py
```

## The same in TypeScript

```bash
npm install @modelcontextprotocol/server zod
```

```typescript title="server.ts" check
import { acceptedContent, inputRequired, McpServer } from "@modelcontextprotocol/server";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { z } from "zod";

const stages = ["new", "qualified", "proposal", "won", "lost"] as const;
type Deal = { id: string; account: string; amount: number; stage: (typeof stages)[number] };

const deals = new Map<string, Deal>([
  ["D1", { id: "D1", account: "Harbour Café", amount: 12_000, stage: "proposal" }],
  ["D2", { id: "D2", account: "Kite School", amount: 4_500, stage: "new" }],
]);

const text = (value: string, isError = false) => ({ content: [{ type: "text" as const, text: value }], isError });
const confirmation = z.object({ confirm: z.boolean().describe("Make this change?") });

function build(): McpServer {
  const server = new McpServer({ name: "mock-crm", version: "1.0.0" });

  server.registerTool(
    "search_deals",
    {
      description: "Find deals by part of the account's name. Returns id, account and stage.",
      inputSchema: z.object({ text: z.string().default(""), limit: z.number().int().min(1).max(20).default(10) }),
      annotations: { readOnlyHint: true },
    },
    async (args) => {
      const hits = [...deals.values()].filter((d) => d.account.toLowerCase().includes(args.text.toLowerCase()));
      return text(JSON.stringify(hits.slice(0, args.limit).map(({ id, account, stage }) => ({ id, account, stage }))));
    },
  );

  server.registerTool(
    "move_deal",
    {
      description: "Move a deal to another stage. The user is asked to confirm each time.",
      inputSchema: z.object({ deal_id: z.string(), stage: z.enum(stages) }),
      annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true },
    },
    async ({ deal_id, stage }, ctx) => {
      const deal = deals.get(deal_id.toUpperCase());
      if (!deal) return text(`No deal '${deal_id}'. Use search_deals to find the id.`, true);

      const responses = ctx.mcpReq.inputResponses;
      if (!responses) {
        const message = `Move ${deal.account} (${deal.id}) from '${deal.stage}' to '${stage}'?`;
        return inputRequired({
          inputRequests: { confirm: inputRequired.elicit({ message, requestedSchema: confirmation }) },
        });
      }
      const answer = await acceptedContent(responses, "confirm", confirmation);
      if (!answer?.confirm) return text("The user said no. Nothing was changed.");
      deal.stage = stage;
      return text(`${deal.id} is now in '${stage}'.`);
    },
  );
  return server;
}

serveStdio(build);
```

Here you can see the two rounds from the [last chapter](chapter:mcp-fundamentals). The function runs **twice**: first it returns the question, then it runs again with the answer. So don't do anything before the confirmation that mustn't happen twice.

## Connect a host

Every host has its own settings file or command, but the content is the same everywhere: a name, and the command that starts the server. In Claude Code, for example:

```bash
claude mcp add --transport stdio mock-crm -- uv run --directory /path/to/crm-server server.py
```

Use an absolute path. If the server doesn't start, run the command yourself in a terminal. You'll usually see the reason straight away.

Then give it the tasks from your list, and watch which tools it chooses. If it takes the wrong one, change the description, and not the prompt of the host. You don't control what other people's hosts say.

When something doesn't work, find the layer first:

| What you see | Look here |
|---|---|
| The server doesn't appear | The command, the path, missing packages |
| It appears, but without tools | An error while starting. Run it in the Inspector |
| The tool is never chosen | Name and description |
| It's chosen, but with wrong arguments | Schema and field descriptions |
| It fails only when writing | Does the host support confirmations? |

> [!WARNING]
> With stdio, standard output belongs to the protocol. A single `print` or `console.log` can break the connection. Write logs to standard error.

## Online, with a sign-in

For more than one user, run it over HTTP, and check who's calling. A `TokenVerifier` decides whether a token is good. This one asks the authorization server:

```python title="remote.py" check
import os

import httpx
from mcp.server import MCPServer
from mcp.server.auth.middleware.auth_context import get_access_token
from mcp.server.auth.provider import AccessToken
from mcp.server.auth.settings import AuthSettings
from mcp.server.mcpserver.exceptions import ToolError
from mcp.server.transport_security import TransportSecuritySettings
from pydantic import AnyHttpUrl

ISSUER = "https://auth.example.com"
ME = "https://crm.example.com/mcp"


class Introspection:
    async def verify_token(self, token: str) -> AccessToken | None:
        login = (os.environ["CLIENT_ID"], os.environ["CLIENT_SECRET"])
        async with httpx.AsyncClient(timeout=5) as http:
            reply = await http.post(f"{ISSUER}/introspect", data={"token": token}, auth=login)
        data = reply.json() if reply.status_code == 200 else {}
        audience = data.get("aud") or []
        audience = [audience] if isinstance(audience, str) else audience
        if not data.get("active") or ME not in audience:        # a token for somebody else doesn't count
            return None
        return AccessToken(
            token=token, client_id=data["client_id"], scopes=data.get("scope", "").split(),
            expires_at=data.get("exp"), subject=data["sub"], resource=ME,
        )


mcp = MCPServer(
    "crm",
    token_verifier=Introspection(),
    auth=AuthSettings(
        issuer_url=AnyHttpUrl(ISSUER),
        resource_server_url=AnyHttpUrl(ME),
        required_scopes=["crm:read"],
        validate_token_resource=True,
    ),
)


def current_user(scope: str) -> str:
    """Use this in every tool. Being signed in isn't the same as being allowed."""
    token = get_access_token()
    if token is None or token.subject is None or scope not in token.scopes:
        raise ToolError(f"This needs the permission {scope}.")
    return token.subject


@mcp.tool()
def my_deals() -> str:
    """List the signed-in user's own deals."""
    return f"deals owned by {current_user('crm:read')}"


app = mcp.streamable_http_app(
    stateless_http=True,
    transport_security=TransportSecuritySettings(allowed_hosts=["crm.example.com"]),
)
```

Replace the addresses, and run it with a normal web server, such as `uvicorn remote:app`, behind HTTPS. It's type-checked, but it needs your own authorization server to run. Don't write one yourself. Use an identity provider that your company has already.

Writing tools need their own permission, such as `crm:write`, **in addition** to the confirmation. One says whether the user may, the other whether they want to.

## Before you release it

- Limits on result size, time and number of calls per user
- A log entry for each change: who, what, before, after
- No stack traces or connection details in errors
- Pinned dependencies, and a note saying which protocol versions you've tested
- A test in which a deal's *name* contains an instruction to the model

## Common mistakes

- **One tool per REST endpoint.** The model then needs four calls for one question. Design around tasks.
- **Confirmation in the prompt.** “Always ask the user first” is a request to the model. `Resolve` and `inputRequired` are rules.
- **Trusting `deal_id`.** It's valid, but may this user see it?

## Summary

- Keep the CRM and the MCP layer apart.
- Reading runs straight away. Writing asks the user, with facts from your system.
- The confirmation isn't an argument that the model could fill in.
- Test in memory, then in the Inspector, then in a host.
- Online, check the token, its audience and the rights, in every tool.

## References

- [Python SDK](https://py.sdk.modelcontextprotocol.io/) and [TypeScript SDK](https://ts.sdk.modelcontextprotocol.io/v2/)
- [Build a server](https://modelcontextprotocol.io/docs/develop/build-server), the official tutorial
- [MCP Inspector](https://modelcontextprotocol.io/docs/tools/inspector)
- [Authorization](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization) in the specification
