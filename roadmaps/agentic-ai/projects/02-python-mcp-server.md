---
title: Python MCP server for a CRM
description: A complete MCP server over a mock CRM with a real database, confirmation for every change, sign-in and an audit log.
problem: "People copy customer data out of the CRM into a chat, and type the result back in by hand."
usecase: "Sales and support teams that want to use CRM data from any AI application that speaks MCP."
level: intermediate
hours: 14 to 18 hours
requires: [building-mcp-servers]
stack: [Python 3.15, MCP Python SDK 2.x, SQLite or PostgreSQL, pytest, Docker]
requirements:
  - "Reading tools: search accounts, read one account with its deals, list open tasks"
  - "Writing tools: move a deal, create a task. Each one asks for confirmation"
  - "One resource with the pipeline stages, and one prompt for meeting preparation"
  - "Every change is logged with user, time, old value and new value"
  - "Creating the same task twice leads to one task"
  - "Runs over stdio and over Streamable HTTP with a token check"
steps:
  - { title: Data first, text: "Create tables and a script for invented test data. Don't use real customers." }
  - { title: Business logic without MCP, text: "Write plain functions with the rules: allowed stages, who owns what." }
  - { title: Reading tools, text: "Add the MCP layer. Keep results short, and test in memory." }
  - { title: Writing tools, text: "Add the confirmation with facts from the database, then the log and the key against duplicates." }
  - { title: Try a host, text: "Connect it to an MCP application, and solve five real tasks." }
  - { title: Put it online, text: "Add the token check and two permissions, for reading and for writing. Package it with Docker." }
result: "“Move the Harbour Café deal to won” leads to a question with the real amount. After a yes, the deal is changed and the log shows who did it."
tests:
  - "Yes, no and no answer for each writing tool"
  - "A user can't read or change another team's account"
  - "Calling `create_task` twice with the same details creates one task"
  - "Over HTTP: no token, an expired token and a token for another service are all refused"
  - "An account whose name contains an instruction changes nothing"
challenges:
  - ["A host doesn't support confirmations", "Let writing fail with a clear message. Don't add a way around it."]
  - ["The model chooses the wrong one of two accounts with similar names", "Return city and owner in the search, and show them in the confirmation."]
extensions:
  - "Offer the same server in TypeScript"
  - "Add an undo tool that uses the log"
  - "Connect a real CRM's test environment instead of the database"
run: ["uv sync", "uv run crm-mcp seed", "uv run mcp dev src/crm_mcp/server.py", "uv run pytest"]
---

## How it fits together

```flow LR "The rules are in the middle, and not in the MCP layer"
h[MCP host] -> srv*[MCP layer|tools, schemas]
srv -> ask[Confirmation]
ask -> rules[Business rules|and rights]
srv -> rules
rules -> db[Database]
rules -> log[Change log]
```

## Folder structure

```text
crm-mcp/
├── src/crm_mcp/
│   ├── server.py      # tools, resource, prompt
│   ├── rules.py       # what's allowed, without MCP
│   ├── store.py       # database
│   ├── audit.py       # who changed what
│   └── auth.py        # token check for HTTP
├── seed/data.sql      # invented customers
├── Dockerfile
└── tests/
```
