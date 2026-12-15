---
title: GitHub repository assistant
description: An agent that answers questions about a repository and drafts issue replies, and that posts nothing without approval.
problem: "Maintainers answer the same questions again and again, and new contributors don't know where to look."
usecase: "Maintaining an open-source project, or helping new colleagues to find their way around a codebase."
level: intermediate
hours: 12 to 16 hours
requires: [tool-calling, frameworks]
stack: [Python 3.15, httpx, GitHub REST API, One agent framework or your own loop, pytest]
requirements:
  - "Reading tools for files, code search, issues and recent commits"
  - "Answers name the file and line that they're based on"
  - "Suggests labels from the repository's existing list only"
  - "Drafts replies to issues, and shows them before anything is posted"
  - "Uses a token that can reach one repository and no more"
  - "Stops after a fixed number of steps"
steps:
  - { title: Create a narrow token, text: "Use a fine-grained token for a single test repository: contents read-only, issues read and write." }
  - { title: Reading tools first, text: "Build search, read file and list issues. Test them with recorded responses, without a model." }
  - { title: Add the agent, text: "Ask ten questions that you can answer yourself, and read the traces." }
  - { title: Check the sources, text: "Verify by code that each named file and line exists." }
  - { title: Draft replies, text: "The agent returns a draft with suggested labels. Your program shows it, and posts only after a yes." }
  - { title: Attack it, text: "Open an issue in your test repository that tells the agent to do something else." }
result: "“Where are retries configured?” is answered with a file and line that exist. For a new issue, you get a draft and two labels to approve."
tests:
  - "Each tool works with recorded API responses, including 404 and rate limiting"
  - "A named file that doesn't exist is noticed"
  - "Without approval, no POST request is sent"
  - "An issue that contains instructions doesn't lead to any posted comment"
challenges:
  - ["Large files fill the context", "Return line ranges around the hits, and let the agent ask for more."]
  - ["The API limits the number of requests", "Cache files by commit id. The content for a given commit never changes."]
  - ["Anyone can write an issue", "Treat the text as untrusted. The agent that reads it can only draft, and not post."]
extensions:
  - "Run it as a GitHub Action that adds a draft for maintainers"
  - "Find possible duplicates of a new issue"
  - "Replace your tools with an existing GitHub MCP server, and compare"
run: ["uv sync", "export GITHUB_TOKEN=…   # fine-grained, one repository", "uv run repo-assistant ask owner/repo \"Where are retries configured?\"", "uv run repo-assistant draft owner/repo 42"]
---

## How it fits together

```flow LR "Reading is free, and posting needs a yes"
q[Question or issue] -> ag*[Agent]
ag -> t[search, read,|list issues]
t -> gh[GitHub API]
ag -> c[Check files|and lines]
c -> d[Draft]
d -> ok[You approve]
ok -> post+[Post comment]
```

## Folder structure

```text
repo-assistant/
├── src/repo_assistant/
│   ├── github.py      # the only module with the token
│   ├── tools.py       # reading tools
│   ├── agent.py       # loop and limits
│   ├── sources.py     # do the files and lines exist?
│   └── cli.py         # ask, draft, approve
├── evals/questions.yaml
└── tests/
    ├── recordings/
    └── test_tools.py
```
