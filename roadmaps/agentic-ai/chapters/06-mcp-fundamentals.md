---
title: Model Context Protocol fundamentals
article: MCP Explained Through Practical Developer Examples
description: "What travels between an AI application and an MCP server: hosts, clients, messages, transports, versions, sign-in and trust."
phase: 3
level: intermediate
minutes: 300
requires: [tool-calling]
why: Without a standard, every AI application needs its own connection to every system. MCP is that standard, and most agent platforms speak it. If you know the messages behind it, you can find problems that no SDK explains to you.
objectives:
  - "Name the roles, and who decides what"
  - "Read the messages of a tool call"
  - "Choose a transport, and explain what each one needs"
  - "Explain how versions and capabilities are agreed on"
  - "List the security duties of hosts and servers"
outcome: You can look at MCP traffic and explain each message, and judge whether a server deserves your trust.
topics: [MCP specification, Hosts, Clients, Servers, Tools, Resources, Prompts, Transports, Lifecycle, Capability negotiation, Authentication, Security, Protocol compatibility]
related:
  - { to: "chapter:building-mcp-servers", why: "The next step: real servers with the official SDKs." }
  - { to: "chapter:claude-developer/mcp", why: "MCP from the Claude side, including Claude Code." }
versions: MCP specification 2026-07-28
checked: 2026-12-15
exercise:
  title: Listen in on a server
  goal: "See the real messages, and understand each one."
  steps:
    - "Run the tiny server from this chapter, and send it the four requests."
    - "Send it a request with version 2025-11-25. What comes back?"
    - "Open an official example server in the MCP Inspector, and look at its message history."
    - "For each message, note who sent it and why."
    - "Pick a public MCP server that interests you. Write down who runs it, what it can see, what it can change and how you'd sign in."
  expected: "An annotated list of messages, and a half-page decision on whether you'd use that server."
  hints:
    - "The Inspector shows requests and responses side by side."
    - "If a server still expects `initialize`, it speaks an older version."
  checklist:
    - "I can explain what `_meta` is for"
    - "I know what happens with an unknown version"
    - "My decision mentions data that the server would see"
  challenge: "Extend the tiny server with a resource. Which two methods does it need?"
---

A protocol sounds abstract. So let's begin with a concrete question: an assistant should answer “Which deals close this month?”, and the deals are in your CRM. Who says what to whom?

## The people in this conversation

```flow TB "The model never talks to the server directly"
user[User] -> host*[Host|the AI application]
host -> model[Model]
host -> client[MCP client|one for each server]
client -> server+[MCP server|you write this]
server -> crm[CRM]
```

- The **host** is the application: a desktop app, an editor, your own agent. It's in charge. It decides which servers are connected, what the model sees and what needs the user's approval.
- The **client** is the part of the host that speaks to one server.
- The **server** offers abilities. It sees the calls that are made to it, and not the conversation.

“MCP server” sounds like a machine in a data centre. Often it's a small program on your own laptop.

## What a server offers

| | Who decides to use it | CRM example |
|---|---|---|
| **Tools** | The model, with the host's permission | `search_deals` |
| **Resources** | The application or the user | `crm://pipeline-stages` |
| **Prompts** | The user, for example from a menu | “Prepare a customer meeting” |

In the other direction, a server can ask the **user** for something, such as a confirmation. This is called **elicitation**. Two other features of that kind, sampling and roots, are deprecated since version 2026-07-28. Don't build anything new on them.

## The messages

MCP uses JSON-RPC 2.0: a request has an id, a method and parameters, and the response has the same id. To show that there's no magic in it, here's a complete little server, without any SDK:

```python title="tiny_mcp.py" run
import json
from typing import Any

VERSION = "2026-07-28"
META = "io.modelcontextprotocol/"
DEALS = [{"name": "Harbour Café", "closes": "2026-12-18"}, {"name": "Kite School", "closes": "2027-02-01"}]

TOOLS = [{
    "name": "deals_closing_by",
    "description": "Deals that close on or before a date, such as 2026-12-31.",
    "inputSchema": {"type": "object", "properties": {"date": {"type": "string"}}, "required": ["date"]},
}]


def handle(request: dict[str, Any]) -> dict[str, Any]:
    params = request.get("params", {})
    asked = params.get("_meta", {}).get(META + "protocolVersion")
    if asked != VERSION:
        return error(request, -32022, "Unsupported protocol version", {"supported": [VERSION], "requested": asked})
    match request["method"]:
        case "server/discover":
            return result(request, supportedVersions=[VERSION], capabilities={"tools": {}}, **cache())
        case "tools/list":
            return result(request, tools=TOOLS, **cache())
        case "tools/call" if params["name"] == "deals_closing_by":
            found = [d["name"] for d in DEALS if d["closes"] <= params["arguments"]["date"]]
            return result(request, content=[{"type": "text", "text": ", ".join(found) or "None"}])
    return error(request, -32601, "Method not found")


def cache() -> dict[str, Any]:
    return {"ttlMs": 300_000, "cacheScope": "public"}


def result(request: dict[str, Any], **fields: Any) -> dict[str, Any]:
    return {"jsonrpc": "2.0", "id": request["id"], "result": {"resultType": "complete", **fields}}


def error(request: dict[str, Any], code: int, message: str, data: Any = None) -> dict[str, Any]:
    body = {"code": code, "message": message} | ({"data": data} if data else {})
    return {"jsonrpc": "2.0", "id": request["id"], "error": body}


def ask(number: int, method: str, version: str = VERSION, **params: Any) -> dict[str, Any]:
    meta = {META + "protocolVersion": version, META + "clientCapabilities": {}}
    return handle({"jsonrpc": "2.0", "id": number, "method": method, "params": {**params, "_meta": meta}})


print(ask(1, "server/discover")["result"]["capabilities"])
print(ask(2, "tools/list")["result"]["tools"][0]["name"])
answer = ask(3, "tools/call", name="deals_closing_by", arguments={"date": "2026-12-31"})
print(json.dumps(answer["result"], ensure_ascii=False))
print(ask(4, "tools/list", version="2025-11-25")["error"]["data"])
```
```text
{'tools': {}}
deals_closing_by
{"resultType": "complete", "content": [{"type": "text", "text": "Harbour Café"}]}
{'supported': ['2026-07-28'], 'requested': '2025-11-25'}
```

It's for understanding only. The real protocol has many more rules, and the [SDKs](chapter:building-mcp-servers) follow them for you.

## Step by step

1. **Discover.** `server/discover` asks which versions and features there are. Every server has to answer it. Clients may skip it.
2. **List.** `tools/list` returns names, descriptions and schemas. The host turns them into tool definitions for its model.
3. **Call.** The model wants a tool. The host checks whether that's allowed, and the client sends `tools/call`.
4. **Result.** Either `complete`, or `input_required` if the server first needs something from the user.

Number 4 is how a confirmation works today. The server doesn't keep a connection open and wait. It answers “I need this first”, and the client sends the **same request again**, with the user's answer:

```flow LR "A confirmation in two rounds"
c[Client|close deal D7] -> s*[Server]
s -> q[input_required|“Close D7?”]
q -> u[User|yes]
u -> c2[Client|same request + answer]
c2 -> s2+[Server|does it]
```

## No session

In version 2026-07-28, MCP became **stateless**. Earlier versions started with an `initialize` handshake, and the server remembered the connection. Now every request carries the version and the client's abilities in `_meta`, so any copy of your server can answer any request. That makes ordinary load balancers and serverless hosting much easier.

If your server has to remember something between calls, such as a shopping basket, it returns an id. The client passes that id as a normal argument next time. Check that the basket belongs to the user, because an id isn't proof of anything.

## Versions and capabilities

- **Versions** are dates. If a server doesn't know the version, it says which ones it supports, and the client tries again with one of those.
- **Capabilities** say what each side can do. A server must not ask for a confirmation if the client hasn't said that it can show one.

Not every host is up to date. Many still speak 2025-11-25 or older, with the handshake. The official SDKs handle several versions at once, which is a good reason to use them. Test with the hosts that your users have.

## Transports

| | stdio | Streamable HTTP |
|---|---|---|
| How it starts | The host starts your program | You run a web service |
| Messages | Lines on standard input and output | HTTP POST |
| Users | One, on the same computer | Many |
| Sign-in | Uses the user's own rights | OAuth |
| Typical mistake | `print` breaks the protocol | No access check in the tools |

An older transport, HTTP with separate server-sent events (SSE), is deprecated. If a tutorial tells you to open `/sse`, look for a newer one.

## Signing in

Remote servers that need a sign-in use **OAuth 2.1**. Your server is the *resource server*: it checks tokens, and doesn't issue them.

1. The client calls without a token, and gets status 401 with the address of a metadata document.
2. That document says which authorization server is responsible.
3. The user signs in there, and agrees.
4. The client sends the access token with **every** request.
5. Your server checks the signature or asks the authorization server, then the expiry, and that the token was issued **for your server**.

The last check is easy to forget. Without it, a token for some other service would work with yours. For the same reason, never pass the token that you received on to another API.

How does an unknown client register with an authorization server? The current way is a **Client ID Metadata Document**: the client's id is a web address with its details. The older dynamic registration is deprecated.

## Trust

Two questions: can the server trust the host, and can the host trust the server?

**If you write a server:**

- Check rights inside each tool, for the signed-in user.
- Treat arguments like input from the internet. A model wrote them, possibly under the influence of a malicious text.
- A local server has all the rights of the user who started it. Limit it to certain folders.

**If you use a server:**

- Its descriptions and results go straight into your model's context. A malicious one can try to steer your agent.
- Hints such as “read only” come from the server itself. They help with display, and they're no protection.
- Install it like any other program: from a known source, with a pinned version and the fewest rights possible.
- Be careful with combinations. One server with private data plus another that can send messages gives an attacker a way out. [Chapter 11](chapter:evaluation-guardrails) explains that in detail.

## When MCP isn't needed

For functions that only your own application uses, ordinary tools are simpler. MCP is worth it when several applications need the same access, or when others should be able to connect.

## Summary

- The host decides, the client speaks, the server offers.
- It's JSON-RPC: discover, list, call, result.
- Since 2026-07-28, there's no handshake and no session. Each request stands by itself.
- Use stdio for one person on one computer, and Streamable HTTP with OAuth for many.
- Tokens have to be meant for your server, and rights are checked in each tool.

## References

- [Specification 2026-07-28](https://modelcontextprotocol.io/specification/2026-07-28) and its [list of changes](https://modelcontextprotocol.io/specification/2026-07-28/changelog)
- [Architecture](https://modelcontextprotocol.io/docs/learn/architecture), with complete example messages
- [Authorization](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization)
- [MCP Inspector](https://modelcontextprotocol.io/docs/tools/inspector) and the [registry](https://registry.modelcontextprotocol.io) of public servers
