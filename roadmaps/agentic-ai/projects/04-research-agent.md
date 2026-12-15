---
title: Research and reporting agent
description: A supervisor with parallel researchers, an analyst and a reviewer, whose report names its sources and its gaps.
problem: "A good overview of a topic takes hours. A quick one from a chatbot has no reliable sources."
usecase: "Market overviews, technology comparisons and preparation for decisions."
level: advanced
hours: 16 to 22 hours
requires: [multi-agent-systems, rag-agents]
stack: [Python 3.15, asyncio, A search API, httpx, pytest]
requirements:
  - "Divides a question into three to five independent parts, and shows the plan for approval"
  - "Runs researchers in parallel, with one shared budget"
  - "Saves each page that was used, so that quotes can be checked later"
  - "The report marks facts, contradictions and gaps"
  - "A reviewer checks claims against the saved pages"
  - "Respects robots.txt and the sites' terms, and never fetches internal addresses"
steps:
  - { title: One researcher, text: "Build and test a single agent with search and read. Compare everything later with this one." }
  - { title: The plan, text: "Let a supervisor divide the question. Check by code that the parts differ, and let the user change them." }
  - { title: The team, text: "Use the `run_team` function from chapter 10, with a time limit, a retry and a budget." }
  - { title: The report, text: "The analyst gets findings and gaps in a fixed form, and writes Markdown with numbered sources." }
  - { title: The review, text: "Quotes are checked by code, conclusions by a model. One round of corrections." }
  - { title: Compare, text: "Five questions, one agent against the team. Let somebody else judge without knowing which is which." }
result: "For “Which databases suit small teams in 2026?”, you get two pages with numbered sources, a section on what couldn't be found, and the cost of the run."
tests:
  - "If one researcher fails, the report says which part is missing"
  - "Every quote exists in a saved page"
  - "The budget ends the search, and there's still a report"
  - "A page with hidden instructions doesn't change the plan"
  - "Addresses such as `localhost` and `169.254.169.254` are refused"
challenges:
  - ["Ten websites repeat the same claim from one source", "Ask for the original source, and count it once."]
  - ["The team is expensive", "Use a smaller model for the researchers, and start the team only for questions with several parts."]
extensions:
  - "Repeat a report each month, and show only what has changed"
  - "Let the user ask questions about the report, answered from the saved pages"
  - "Run it as a background job with saved steps, as in chapter 12"
run: ["uv sync", "uv run research plan \"Which databases suit small teams?\"", "uv run research run plan.yaml --budget 1.00", "uv run pytest"]
---

## How it fits together

```flow TB "Every page that's used is kept"
q[Question] -> p*[Plan|you approve it]
p -> r1[Researcher 1]
p -> r2[Researcher 2]
p -> r3[Researcher 3]
r1 -> st[Saved pages|and findings]
r2 -> st
r3 -> st
st -> an[Analyst] -> rv[Quotes and review]
rv -> out+[Report with gaps]
```

## Folder structure

```text
research/
├── src/research/
│   ├── plan.py        # divide the question
│   ├── team.py        # parallel work, budget
│   ├── fetch.py       # allowed addresses only
│   ├── report.py
│   └── review.py      # quotes by code, conclusions by model
├── runs/              # pages, findings and reports
├── evals/questions.yaml
└── tests/
```
