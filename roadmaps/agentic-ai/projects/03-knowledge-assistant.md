---
title: RAG knowledge assistant
description: An assistant for internal documents that respects access rights, quotes its sources and says when it doesn't know.
problem: "The answer is in some document, but nobody finds it. And a search that shows confidential files to everyone isn't a solution."
usecase: "Internal help desks, onboarding and policy questions in companies with many documents."
level: advanced
hours: 16 to 20 hours
requires: [rag-agents]
stack: [Python 3.15, PostgreSQL with pgvector, An embedding model, FastAPI, pytest]
requirements:
  - "Reads Markdown, HTML and PDF, and keeps the page, the heading and the link"
  - "Updates changed documents and removes deleted ones"
  - "Filters by the user's rights before searching"
  - "Combines word search and meaning search"
  - "Every statement has a quote that's checked by code"
  - "Says “I can't find that” and names the closest document"
steps:
  - { title: Collect questions, text: "Ask colleagues for 30 real questions, and note the right page for each." }
  - { title: Ingest, text: "Split at headings, save rights and hashes, and run it twice. The second run should change nothing." }
  - { title: Measure search, text: "Word search first, then both. Write down recall at 5." }
  - { title: Answer with quotes, text: "One search, one answer. Check each quote, and drop claims without one." }
  - { title: Search again if needed, text: "Let the agent try other words if the first results are weak, at most twice." }
  - { title: Build the page, text: "Show the answer, the quotes and links, and a button for “this is wrong”." }
result: "A question about the travel policy gets a two-sentence answer with a literal quote and a link. A question about salaries finds nothing for people without the right to see it."
tests:
  - "Recall at 5 on your 30 questions stays above your target"
  - "Two users with different rights get different results for the same question"
  - "A changed quote is noticed"
  - "A deleted document disappears from the results after the next update"
  - "Questions without an answer don't get an invented one"
challenges:
  - ["Old and new versions contradict each other", "Save the date and the status, prefer the valid version, and show the date in the answer."]
  - ["Tables from PDFs turn into nonsense", "Look at what was extracted before you index it. Handle important tables separately."]
extensions:
  - "Collect questions without an answer, and show them to the authors of the documents"
  - "Add reranking, and measure whether it's worth the time"
  - "Offer the search as an MCP server"
run: ["docker compose up -d db", "uv run kb ingest ./documents", "uv run kb measure evals/questions.yaml", "uv run uvicorn kb.api:app"]
---

## How it fits together

```flow TB "Rights come before the search"
docs[Documents] -> ing[Ingest] -> db[PostgreSQL|text, vectors, rights]
u[User and question] -> r*[Filter by rights]
r -> s[Word and|meaning search]
db -> s
s -> a[Answer] -> q[Check quotes]
q -> out+[Answer with links]
q --> s: search again, at most twice
```

## Folder structure

```text
kb/
├── src/kb/
│   ├── ingest.py      # split, hash, update
│   ├── search.py      # rights, words, vectors
│   ├── answer.py      # prompt and limits
│   ├── quotes.py      # checked by code
│   └── api.py
├── evals/questions.yaml
├── migrations/
└── tests/
```
