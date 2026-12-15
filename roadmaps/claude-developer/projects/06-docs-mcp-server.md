---
title: MCP server for engineering docs
description: A Python MCP server with several tools over your team's documents and decisions, connected to Claude Code.
problem: "Design decisions are spread over files and folders. An assistant that doesn't know them suggests what the team rejected last year."
usecase: "Giving Claude Code, and other MCP applications, access to a team's decisions and runbooks."
level: intermediate
hours: 12 to 16 hours
requires: [mcp]
stack: [Python 3.15, MCP Python SDK 2.x, SQLite full-text search, pytest]
requirements:
  - "Tools to search, read one document, list recent decisions, and find who owns a service"
  - "One tool that writes: a draft of a new decision, saved to a drafts folder only"
  - "Results are short, with a way to read more"
  - "Only documents inside the chosen folder can be reached"
  - "Error messages that help the model to correct itself"
  - "Runs over stdio for one person, and over Streamable HTTP for a team"
steps:
  - { title: Write questions first, text: "Collect 15 questions that your team really asks. They decide which tools you need." }
  - { title: Index the documents, text: "Use SQLite full-text search, and update only the files that changed." }
  - { title: Reading tools, text: "Build and test each in memory before connecting a model." }
  - { title: The writing tool, text: "New files only, in one folder, never overwriting. Ask for confirmation." }
  - { title: Connect it, text: "Add it to Claude Code, and ask your 15 questions. Note which tool was used." }
  - { title: Make it shared, text: "Add HTTP with a token check, and decide who may see which folder." }
result: "In Claude Code, “Did we decide anything about retries?” finds the right decision record and names the file."
tests:
  - "Each tool in memory: success, no result and bad input"
  - "Paths such as `../` and absolute paths don't work"
  - "The writing tool can't overwrite an existing file"
  - "Over HTTP, a request without a valid token is refused"
  - "For at least 12 of the 15 questions, the right tool is chosen. Set the target to suit your own documents"
challenges:
  - ["The model reads whole documents when one paragraph would do", "Return passages from the search, with a heading and a name for reading on."]
  - ["Nobody trusts old documents", "Return the date of the last change with every result."]
extensions:
  - "Offer important documents as MCP resources"
  - "Add a prompt that writes a decision record with your template"
  - "Write the same server in TypeScript"
run: ["uv sync", "uv run docs-mcp index ./docs", "uv run mcp dev src/docs_mcp/server.py", "claude mcp add --transport stdio team-docs -- uv run --directory $PWD docs-mcp serve"]
---

## How it fits together

```flow LR "One writing tool, kept apart from the rest"
cc[Claude Code] -> srv*[MCP server]
other[Other MCP apps] -> srv
srv -> s[search, read,|recent, owner]
srv -> w[draft_decision|asks first]
s -> idx[SQLite index]
idx --> docs[Documents]
w -> drafts[drafts folder]
```

## Folder structure

```text
docs-mcp/
├── src/docs_mcp/
│   ├── server.py      # tools and descriptions
│   ├── index.py       # full-text search
│   ├── files.py       # the only file access
│   └── auth.py        # for HTTP
├── evals/questions.yaml
└── tests/test_tools.py
```
