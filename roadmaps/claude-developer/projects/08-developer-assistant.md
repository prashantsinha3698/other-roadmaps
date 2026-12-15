---
title: "Capstone: AI-powered developer assistant"
description: "Bring it all together: an assistant that knows a codebase and its docs, uses tools, proposes changes, and is measured and monitored."
problem: "Developers lose time on finding things: how a part works, what was decided, which test covers it. The knowledge exists, in four places."
usecase: "An internal assistant for an engineering team, with read access to one repository and its documentation."
level: advanced
hours: 40 to 60 hours
requires: [agent-sdk, mcp, rag, evaluation-security, deployment]
stack: [Python 3.15, FastAPI, Claude API, MCP, PostgreSQL with pgvector, Docker, GitHub Actions, OpenTelemetry]
requirements:
  - "Answers questions about one repository and its docs, with links to file and line or to the page"
  - "Finds the tests that cover a piece of code, and drafts missing ones"
  - "Drafts a fix for an issue as a branch or a patch. It never merges, and never pushes to the main branch"
  - "Code search, issues and docs are each available through MCP tools"
  - "Users sign in, and see only repositories they have access to"
  - "Limits for each user, for each run, and for the whole day"
  - "An evaluation with at least 40 tasks, and a dashboard or report for quality, cost and time"
  - "A fallback and a clear message when the model isn't available"
steps:
  - { title: Write the specification, text: "Two pages: users, three main tasks, what it must never do, and how you'll measure success. Decide what's out of scope." }
  - { title: Build the evaluation, text: "40 tasks on a repository you know. Do ten by hand, so that you know what good looks like." }
  - { title: Search, text: "Code and documentation need different indexing. Measure both." }
  - { title: Tools, text: "Put them behind MCP, reading only at first. Test each one without a model." }
  - { title: The assistant, text: "Begin with a simple loop. Add subagents only if the evaluation shows that they help." }
  - { title: Drafting changes, text: "Work in a container with a fresh clone and no credentials. Run the tests there, and give the result to a person." }
  - { title: The service, text: "Sign-in, streaming, a queue for long runs, limits and traces." }
  - { title: Attack and release, text: "Put instructions into an issue and a code comment. Then deploy for three colleagues or friends, and watch what they ask." }
result: "A deployed application with a README that shows the architecture, the evaluation results, the cost of a typical question and the known weaknesses."
tests:
  - "Unit tests for tools, limits and access, without a model"
  - "The evaluation, run before each release, with results kept in the repository"
  - "Injection tests: instructions in issues, comments and docs cause no unwanted action"
  - "An access test: a user without rights to a repository gets no trace of it, not even in an error"
  - "Failure tests: provider down, database down, run over budget"
challenges:
  - ["The scope keeps growing", "Finish one task well, from search to evaluation, before you start the second."]
  - ["Answers sound right but point to the wrong line", "Let code check that each file and line exists and contains what was quoted."]
  - ["Drafted fixes make the tests pass by changing the tests", "Show changes to tests separately, and have the evaluation look for them."]
extensions:
  - "Review pull requests, with comments only where there's a failing input"
  - "Compare two models, or two levels of effort, on your evaluation"
  - "Let the assistant suggest improvements to the documentation when it can't find an answer"
run: ["cp .env.example .env", "docker compose up --build", "uv run assistant index ./path/to/repo", "uv run assistant eval"]
---

## How it fits together

```flow TB "Reading happens in the service. Changes happen in a sealed container"
dev[Developer] -> api*[FastAPI|sign-in, limits]
api -> agent[Assistant loop]
agent -> claude[Claude API]
agent -> mcp[MCP tools]
mcp -> code[Code search]
mcp -> docs[Docs search]
mcp -> issues[Issues, read-only]
code -> db[PostgreSQL|index, history, usage]
docs -> db
agent -> q[Queue]: draft a change
q -> box[Container|no credentials]
box -> patch+[Patch for review]
api -> otel[Traces and costs]
```

## Folder structure

```text
dev-assistant/
├── SPEC.md
├── compose.yaml
├── src/assistant/
│   ├── api/            # routes, sign-in, streaming
│   ├── agent/          # loop, prompts, limits
│   ├── tools/          # MCP servers
│   ├── index/          # code and docs
│   ├── sandbox/        # containers for drafts
│   └── telemetry.py
├── evals/
│   ├── tasks.yaml
│   └── reports/
├── infra/
└── tests/
```

## What to put in the README

1. The problem, in two sentences, and a short recording.
2. The architecture diagram, with the reasons for two decisions you could have made differently.
3. The evaluation results, including what fails.
4. What a typical question costs, and how long it takes.
5. What it must never do, and how that's enforced.
6. How to run it, tested on a machine that isn't yours.

Put the most work into the third and fifth points. They show how you think about risk, and not only that you can build something.
