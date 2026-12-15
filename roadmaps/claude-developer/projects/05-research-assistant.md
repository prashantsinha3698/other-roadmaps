---
title: Automated research assistant
description: An Agent SDK program that researches a question, checks each claim against its source, and stays within a budget.
problem: "Good research means reading many pages, and noting which claim came from where. People skip the second part when they're short of time."
usecase: "Comparing libraries, preparing a technical decision, or a monthly overview of changes in a field."
level: advanced
hours: 16 to 24 hours
requires: [subagents, agent-sdk]
stack: [Python 3.15, Claude Agent SDK, Pydantic, pytest]
requirements:
  - "Takes a question, and produces a report in Markdown with numbered sources"
  - "Splits the question into at most four parts, and researches them side by side"
  - "Each claim has a source and a short supporting quote, and a separate step checks both"
  - "Claims that can't be confirmed are removed or clearly marked"
  - "Hard limits for turns, dollars and minutes, with a partial report if one is reached"
  - "A log of every search and page, so that a run can be followed afterwards"
steps:
  - { title: One agent, text: "Web search and page reading only, no files and no shell. Ask for a structured result." }
  - { title: Limits and log, text: "Add these before anything else. Research agents like to keep going." }
  - { title: Split the work, text: "A lead agent plans, and subagents research one part each. Give each a goal, limits and a report format." }
  - { title: Check the claims, text: "For each claim, fetch the page again and look for the quote with ordinary code. Only then ask a model whether it supports the claim." }
  - { title: Write the report, text: "From checked claims only. Show disagreements between sources instead of hiding them." }
  - { title: Evaluate it, text: "Use ten questions where you know the answer. Count wrong claims, missing points and cost." }
result: "`uv run research \"Which Python HTTP clients support HTTP/3?\"` writes a report of one or two pages with sources, the cost, and a list of what it couldn't confirm."
tests:
  - "A claim whose quote isn't on the page is removed"
  - "When the budget runs out, the report says that it's incomplete"
  - "The agent has no tool that writes files or runs commands"
  - "Ten known questions, with the share of correct claims noted for each version"
challenges:
  - ["Subagents research the same thing", "Give each one a clear boundary, including what the others are covering."]
  - ["A page tells the agent what to do", "Web pages are data. Without dangerous tools, an injected instruction can do little more than spoil one source."]
extensions:
  - "Send hard questions to a stronger model, and easy ones to a cheaper model"
  - "Run it on a schedule, and report only what's new since last time"
  - "Build the same thing with LangGraph, and compare"
run: ["uv sync", "export ANTHROPIC_API_KEY=...", "uv run research \"your question\" --max-usd 1.00"]
---

## How it fits together

```flow TB "Nothing reaches the report without passing the check"
q[Question] -> lead*[Lead agent|plans]
lead -> a[Researcher 1]
lead -> b[Researcher 2]
lead -> c[Researcher 3]
a -> claims[Claims with quotes]
b -> claims
c -> claims
claims -> check[Check quotes|with code]
check -> write+[Report]
check --> drop~[Removed claims]
```

## Folder structure

```text
research/
├── src/research/
│   ├── cli.py
│   ├── agents.py      # options, prompts, limits
│   ├── models.py      # Claim, Source, Report
│   ├── verify.py      # no AI in the first step
│   └── log.py
├── evals/questions.yaml
└── tests/
```

> [!WARNING]
> Respect the terms of the sites you read, and quote only short passages. Read important sources yourself before you rely on the report.
