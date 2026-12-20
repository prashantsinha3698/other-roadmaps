---
title: "Tally: one app that grows all year"
description: An expense tracker that starts as a small script in month two and gains one new layer in every phase, up to the cloud and AI.
problem: "Most learners finish with twenty small exercises that have nothing to do with each other. They've never had to change code they wrote six months ago, and that's most of the job."
usecase: "Your own spending, a shared flat, or a small club. And later, the project that shows an employer how you've developed."
level: beginner
hours: 60 to 80 hours, spread over the whole roadmap
requires: [getting-started, git-github, fundamentals, data-structures, functions-modules-oop]
stack: [Python, SQLite then PostgreSQL, FastAPI, pandas, Docker, AWS, scikit-learn, Claude API]
requirements:
  - "Milestone 1 works from the command line: add, list, and total by month and category"
  - "Every later milestone keeps the earlier ones working, with the tests to prove it"
  - "Amounts are whole cents, never floats"
  - "Each milestone is a Git tag with a short changelog entry"
  - "The README always matches the current state"
  - "Made-up sample data only. Your real spending never goes into the repository"
steps:
  - { title: "Milestone 1, week 8: a script that's useful", text: "`tally add 12.50 food \"Lunch\"`, `tally list`, `tally report --month 2026-12`. Store the data as JSON. Split it into modules, and commit small steps." }
  - { title: "Milestone 2, weeks 9 to 19: solid", text: "Import a bank export as CSV, skip rows that are already there, and collect the ones that can't be read. Add tests, type hints and Ruff, and make it installable with `uv tool install`. Let rules decide the category, as a registry of small functions." }
  - { title: "Milestone 3, weeks 20 to 28: a service", text: "Move to PostgreSQL with migrations, and write a FastAPI backend with sign-in. Large imports run in the background. A webhook or an email reports when someone goes over their budget. The command line now talks to the API." }
  - { title: "Milestone 4, weeks 29 to 33: insight", text: "A monthly report with pandas: trends, the largest changes, recurring payments, as an Excel file with a chart. Accept photos of receipts, and straighten them with OpenCV." }
  - { title: "Milestone 5, weeks 34 to 39: in production", text: "Docker Compose with API, worker, database and Redis. CI on every pull request. Put it on a server with HTTPS, structured logs, metrics and one alert." }
  - { title: "Milestone 6, weeks 40 to 46: in the cloud", text: "Receipts go straight to S3, a queue starts the processing, and Lambda does the work. Describe everything with Terraform. Run the API on a local Kubernetes cluster as well, to compare." }
  - { title: "Milestone 7, weeks 47 to 50: smart", text: "Train a model that suggests a category, and measure it against your rules from milestone 2. Then add questions in plain language: “What did I spend on trains this year?” The model chooses a prepared query, and your code does the maths." }
result: "A repository with seven tags and a year of history. Anyone can start the current version with one command, and see in the changelog how it got there."
tests:
  - "Adding 0.10 three times gives exactly 0.30"
  - "Importing the same bank file twice adds nothing the second time"
  - "One user can't see another's expenses, in the API or in a question to the assistant"
  - "A migration from the previous milestone keeps all the data"
  - "The suggested category is better than the rules on data that the model hasn't seen, or you say in the README that it isn't"
challenges:
  - ["The code from week 8 embarrasses you in week 20", "Good, that's progress. Write tests for what it does now, then change it step by step. Don't start again from nothing."]
  - ["Two equal payments on the same day", "They may both be real. Build the key from the bank's reference if there is one. Otherwise count equal rows within a file, and include that number."]
  - ["A question about sums goes to the search over documents", "Language models are poor calculators. Give the model a tool that runs a fixed query with parameters, and let it only phrase the result."]
extensions:
  - "Several currencies, with the exchange rate of the day"
  - "A shared account in which people settle up, with as few payments as possible"
  - "A small front end with HTMX or React"
run: ["uv run tally add 12.50 food \"Lunch\"   # milestone 1", "docker compose up --build              # from milestone 5"]
---

## How it fits together

```flow LR "What's added in each phase"
cli[1. Script|JSON file] -> pkg[2. Package|tests, CSV import]
pkg -> api*[3. Service|API, PostgreSQL]
api -> data[4. Reports|pandas, OpenCV]
data -> ops[5. Production|Docker, CI, metrics]
ops -> cloud[6. Cloud|S3, Lambda, Terraform]
cloud -> ai+[7. Smart|model, questions]
```

One rule makes this work: the core, which knows what an expense is and how to add them up, never learns where the data comes from or who's asking. The storage changes three times in this year. If your `Expense` class doesn't notice, you did it well.

Don't prepare milestone 1 for milestone 6. Build what you need today. Learning how to change things later is the purpose of the whole exercise.

## Folder structure

This is how it looks from the third milestone on:

```text
tally/
├── pyproject.toml
├── CHANGELOG.md
├── compose.yaml
├── src/tally/
│   ├── core/             # Expense, rules, reports: no files, no web, no database
│   ├── importers/        # one module per bank format
│   ├── storage/          # models, queries
│   ├── api/              # routes, sign-in
│   ├── jobs/             # background work
│   └── cli.py
├── migrations/
├── infra/                # Terraform, from milestone 6
├── samples/              # made-up exports and receipts
└── tests/
```
