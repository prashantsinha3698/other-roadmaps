---
title: Python-powered AI assistant
description: A command-line assistant that answers questions from a folder of your own documents and shows which file each answer came from.
problem: "The answer is in one of forty documents, and nobody remembers which. A chatbot that hasn't read them will happily make something up."
usecase: "Team handbooks, product manuals, course notes or meeting minutes."
level: advanced
hours: 12 to 18 hours
requires: [files-apis-automation, testing-quality, ai-automation, rag]
stack: [Python 3.15, Anthropic SDK, SQLite full-text search, pytest]
requirements:
  - "Index a folder of Markdown or text files, split into passages"
  - "Find the best passages for a question, and send only those to the model"
  - "Every answer names the files it used"
  - "It says “I couldn't find that in your documents” when the passages don't cover the question"
  - "It shows the cost of each question, and stops at a daily limit you set"
  - "A set of 15 or more test questions, with the file that should answer each"
steps:
  - { title: Write the questions first, text: "Choose a folder, and write 15 questions with the right file for each. Include three that the documents can't answer." }
  - { title: Index the folder, text: "Split each file at its headings. Store the passages in SQLite with full-text search (`FTS5`), so there's no extra service to run." }
  - { title: Measure the search alone, text: "For each question, is the right file in the top three? Improve this before you involve a model. No prompt can fix a passage that was never found." }
  - { title: Add the model, text: "Send the passages with their file names. Ask for an answer and a list of sources, using structured output as in [the AI and automation chapter](chapter:ai-automation)." }
  - { title: Check the sources, text: "Reject any source that wasn't among the passages you sent." }
  - { title: Handle the rest, text: "Rate limits, network errors, the daily limit, and an empty folder." }
result: "`ask \"How many leave days do I get?\"` prints a short answer, the file name and the cost. A question outside the documents gets “not found”."
tests:
  - "Search finds the right file in the top three for at least 12 of your 15 questions. Adjust the target to your own documents"
  - "With a fake client, an answer that cites an unknown file is rejected"
  - "The three unanswerable questions don't get invented answers. Run this one against the real model, separately"
  - "The daily limit stops the next call"
challenges:
  - ["Search misses questions with different wording", "Add a few synonyms by hand, or move to embeddings, as in [the RAG chapter](chapter:claude-developer/rag)."]
  - ["Text in a document that gives orders to the model", "Mark passages clearly as quoted material, and give the assistant no tools that could do damage."]
extensions:
  - "Index only the files that changed"
  - "Offer the search as an MCP tool, so other AI apps can use it"
  - "Add a small web page with FastAPI and streaming"
run: ["uv sync", "ant auth login   # or set ANTHROPIC_API_KEY", "uv run ask index ./docs", "uv run ask \"How many leave days do I get?\""]
---

## How it fits together

```flow LR "Search narrows it down, and the model writes the answer"
docs~[Your folder] -> idx[Index|SQLite FTS5]
q[Question] -> idx
idx -> top[Top passages]
top -> llm*[Model]
llm -> check[Check sources]
check -> out+[Answer and files]
```

## Folder structure

```text
ask-my-docs/
├── pyproject.toml
├── src/ask/
│   ├── cli.py
│   ├── index.py          # split files, fill the table
│   ├── search.py         # question in, passages out
│   ├── answer.py         # prompt, model call, source check
│   └── budget.py         # cost per question and daily limit
├── evals/questions.yaml  # question, expected file
└── tests/
```

> [!NOTE]
> Whatever you index is sent to the model provider, a few passages at a time. Don't use documents you aren't allowed to share.
