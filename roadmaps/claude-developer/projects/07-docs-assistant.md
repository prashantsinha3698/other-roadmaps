---
title: Documentation assistant with an evaluation suite
description: "A RAG application with hybrid search and citations, and the tests that prove whether a change made it better."
problem: "Most documentation bots look good in a demo. Nobody can say how often they're wrong, or whether last week's change helped."
usecase: "Technical documentation, internal policies or a product's help centre."
level: advanced
hours: 24 to 32 hours
requires: [rag, evaluation-security]
stack: [Python 3.15, Anthropic SDK, PostgreSQL with pgvector, an embedding model, FastAPI, pytest]
requirements:
  - "Reads Markdown or HTML documentation, and updates only what has changed"
  - "Combines word search and meaning search"
  - "Every answer has sources that open at the right section"
  - "Says “not in the documentation” when that's true"
  - "An evaluation with at least 50 questions, 10 of them unanswerable"
  - "Separate numbers for retrieval, for the answers and for cost, saved for each run"
  - "CI stops a change that makes the results clearly worse"
steps:
  - { title: Questions before code, text: "Write the 50 questions, each with the page that answers it. Have someone else write ten of them." }
  - { title: Word search alone, text: "Build the index and measure recall in the top five. This is your baseline." }
  - { title: Add embeddings, text: "Compare two models on your questions. Then combine, and measure again." }
  - { title: Answers with citations, text: "Use search result blocks, as in [chapter 11](chapter:rag)." }
  - { title: Judge the answers, text: "Use code for sources and refusals, and a model for “is every claim supported?”. Check the judge against 30 of your own ratings." }
  - { title: Attack it, text: "Add a page with hidden instructions to a test copy. What happens?" }
  - { title: Automate, text: "Make it one command, with a saved report that shows the difference from the last run." }
result: "A web page or command that answers with sources, and a report such as “recall 92%, supported 88%, refused correctly 9 of 10, $0.011 per question”, with your own numbers."
tests:
  - "Chunks keep their headings, and no text is lost or doubled"
  - "Deleted pages disappear from the index"
  - "A user without access to a section never gets its chunks"
  - "The evaluation itself: a deliberately broken search must lower the score"
challenges:
  - ["The score moves between runs without any change", "Run each version three times, and treat smaller differences as noise."]
  - ["Good retrieval, poor answers", "Look at what was actually sent. Often there are too many passages, or two that contradict each other."]
extensions:
  - "Add a reranker, and keep it only if the numbers justify its cost"
  - "Collect “was this helpful?” answers, and turn the bad ones into new cases"
  - "Offer the search as an MCP tool"
run: ["docker compose up -d db", "uv run docs-bot index https://docs.example.com", "uv run docs-bot ask \"How do I rotate a key?\"", "uv run docs-bot eval --runs 3"]
---

## How it fits together

```flow TB "The evaluation uses the same code as the real application"
docs[Documentation] -> split[Split and index]
split -> db[PostgreSQL|text and vectors]
user[Question] -> search*[Hybrid search]
db -> search
search -> llm[Claude|with citations]
llm -> ans+[Answer and sources]
cases[50 questions] -> ev[Evaluation]
ev -> search: recall
ev -> llm: support, refusals
ev -> rep[Report]
```

## Folder structure

```text
docs-bot/
├── compose.yaml
├── src/docs_bot/
│   ├── ingest.py
│   ├── chunk.py
│   ├── search.py
│   ├── answer.py
│   └── api.py
├── evals/
│   ├── cases.yaml
│   ├── judge.py
│   └── reports/        # one file for each run
└── tests/
```

> [!NOTE]
> Use documentation that you're allowed to copy and send to a model provider. Many open-source projects allow this in their licence.
