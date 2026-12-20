---
title: Python MCP server
description: "Optional: give AI assistants safe, read-only access to something you already use, such as your notes or a local database."
problem: "AI assistants can't see your data unless you paste it in. A small server lets them ask for exactly what they need."
usecase: "Letting a coding assistant look up tickets, notes, or the structure of a database."
level: advanced
hours: 8 to 12 hours
requires: [functions-modules-oop, testing-quality, ai-automation]
stack: [Python 3.15, MCP Python SDK 2, SQLite, pytest]
requirements:
  - "Three to five tools, each doing one clear thing"
  - "Descriptions that a model can use without seeing your code"
  - "Everything is read-only, and limited to one folder or database"
  - "Results are short, and say when there's more"
  - "Error messages say what to try next"
steps:
  - { title: Choose the questions, text: "Write five things you'd want to ask an assistant about this data. The tools come from those, not from your tables." }
  - { title: Write plain functions, text: "Search, get one item, list recent. Test them as ordinary Python." }
  - { title: Turn them into tools, text: "Add `@mcp.tool()`, type hints and docstrings. Test in memory with `Client(mcp)`, as in [the AI and automation chapter](chapter:ai-automation)." }
  - { title: Try it with an assistant, text: "Add it to an app that supports MCP, such as Claude Code, and ask your five questions. Where it picks the wrong tool, change the description." }
  - { title: Lock it down, text: "Open the database in read-only mode. Refuse paths outside the folder. Cap the size of the results." }
result: "The assistant answers your five questions with real data, and a request to change or delete something isn't possible."
tests:
  - "Each tool: a normal call, nothing found, and bad input"
  - "A path such as `../../.ssh/id_rsa` is refused"
  - "A result with 10,000 rows is cut short, and says so"
challenges:
  - ["The assistant calls the wrong tool", "The names or descriptions are too similar. Say when to use each one, and when not to."]
  - ["`print()` breaks the connection", "A local server talks over standard output. Send your logs to standard error instead."]
extensions:
  - "Run it over HTTP for other people, with authorisation. See [the Agentic AI chapter](chapter:agentic-ai/building-mcp-servers) first"
  - "Add one write tool that asks for confirmation"
run: ["uv run mcp dev src/notes_server/server.py   # opens the inspector", "uv run pytest"]
---

## How it fits together

```flow LR "The assistant only sees what your tools return"
a[AI assistant|MCP client] -> s*[Your server]: tool call
s -> f[Plain functions]
f -> d+[Notes or database|read-only]
s --> a: short result
```

## Folder structure

```text
notes-server/
├── pyproject.toml
├── src/notes_server/
│   ├── server.py         # tools and descriptions only
│   └── notes.py          # plain functions, tested on their own
└── tests/
    ├── test_notes.py
    └── test_tools.py     # through an in-memory client
```
