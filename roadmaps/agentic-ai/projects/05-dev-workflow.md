---
title: Multi-agent development workflow
description: A planner, a developer and a reviewer turn an issue into a tested branch. Tests decide, and a person merges.
problem: "One agent that writes code and judges it itself tends to be satisfied too early."
usecase: "Small, well-described changes: bug fixes, missing tests, dependency updates."
level: advanced
hours: 18 to 24 hours
requires: [multi-agent-systems, evaluation-guardrails]
stack: [Python 3.15, A coding agent SDK, Git worktrees, Docker, pytest]
requirements:
  - "The planner turns an issue into acceptance criteria and a list of files"
  - "The developer works in its own worktree, inside a container without network access"
  - "Tests, linter and type checker decide whether it's finished"
  - "The reviewer sees only the issue, the diff and the test results"
  - "At most three rounds, then a person takes over"
  - "The result is a branch with a summary. Nothing is merged automatically"
steps:
  - { title: A practice repository, text: "Use a small project with good tests, and prepare five issues whose solution you know." }
  - { title: The checks, text: "Write one command that runs tests, linter and types. It's the judge for everything that follows." }
  - { title: One developer agent, text: "Let a single agent solve the five issues. Note the success rate and the cost." }
  - { title: Isolate it, text: "Move it into a container with only the worktree mounted, and without secrets." }
  - { title: Planner and reviewer, text: "Add them one after another, and measure after each one whether the result improves." }
  - { title: Hand it over, text: "Create a branch with the plan, the test results, the open points and the cost." }
result: "From an issue, you get a branch in which a new test fails without the change and passes with it, plus a summary that a colleague can review in five minutes."
tests:
  - "The new test really fails on the old code"
  - "Deleted or weakened tests are noticed, and stop the run"
  - "The container can't reach the network or files outside the worktree"
  - "After three unsuccessful rounds, the run ends with a clear report"
challenges:
  - ["The agent makes tests pass by changing them", "Compare test files with the original, and require approval for each change to an existing test."]
  - ["The reviewer finds something to complain about every time", "Ask only for problems that break a criterion, with the line and a way to show them."]
extensions:
  - "Work on several independent issues in parallel"
  - "Start it from a label in your issue tracker"
  - "Compare two models as the developer"
run: ["uv sync", "docker build -t dev-sandbox sandbox/", "uv run workflow solve issues/003.md", "git log --oneline workflow/003"]
---

## How it fits together

```flow TB "Tests decide, and not the agents"
i[Issue] -> p[Planner|criteria, files]
p -> d*[Developer|in a container]
d -> t[Tests, linter,|types]
t --> d: failed
t -> r[Reviewer|sees only the diff]
r --> d: broken criterion
r -> b+[Branch] -> h[A person merges]
```

## Folder structure

```text
workflow/
├── src/workflow/
│   ├── planner.py
│   ├── developer.py
│   ├── checks.py       # the judge
│   ├── reviewer.py
│   └── sandbox.py      # container and worktree
├── sandbox/Dockerfile
├── issues/             # practice issues
└── tests/
```
