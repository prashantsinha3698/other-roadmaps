---
title: Data-processing service
description: Accepts messy CSV files, cleans them in the background, and reports exactly what it changed and what it rejected.
problem: "Files from other people arrive with missing columns, three date formats and numbers such as “12,50”. Someone fixes them by hand each month, and nobody knows what was changed."
usecase: "Importing supplier price lists, bank exports, survey results or event signups."
level: advanced
hours: 15 to 20 hours
requires: [testing-quality, databases-async, data-engineering]
stack: [FastAPI, Pydantic, SQLite or PostgreSQL, Polars (optional), pytest]
requirements:
  - "Upload a file and get a job id back straight away"
  - "A worker processes the file a row at a time, so memory use stays flat"
  - "Each rejected row is kept with its line number and the reason"
  - "The result can be downloaded, with a summary of counts and totals"
  - "Uploading the same file twice doesn't count it twice"
  - "Files over a set size, or of the wrong type, are refused"
steps:
  - { title: Collect ugly data, text: "Make five small files, each broken in one way: a wrong header, mixed dates, an odd encoding, a missing value, a duplicate row. These become your tests." }
  - { title: Write the row rules, text: "A Pydantic model for one clean row, and one function that turns a raw row into it or gives a reason. No files or web code yet." }
  - { title: Stream the file, text: "Use a generator, as in [the advanced Python chapter](chapter:advanced-python). Check memory use on a million generated rows." }
  - { title: Add jobs, text: "A `job` table with a status and counts. A separate worker process picks up waiting jobs." }
  - { title: Add the API, text: "Upload, status, download, and the list of rejected rows. Work out a hash of the file to spot repeats." }
  - { title: Test recovery, text: "Stop the worker halfway through and start it again. Decide whether the job resumes or starts over, and make sure nothing is counted twice." }
result: "You upload 100,000 rows, get a job id in under a second, and a little later see a summary such as `99,412 accepted, 588 rejected`, with a reason for every rejection."
tests:
  - "Each of the five ugly files gives the expected accepted and rejected rows"
  - "The same file twice gives one set of results"
  - "A worker that's stopped halfway doesn't leave duplicates"
  - "A 200 MB file is refused, without being read into memory first"
challenges:
  - ["Guessing the date format", "Don't guess for each row. `03/04/2026` is ambiguous, so ask for the format once per file, or reject it."]
  - ["Jobs stuck in “running”", "Record when the job last made progress. Take it over if that was too long ago."]
extensions:
  - "Let users save a column mapping for each supplier"
  - "Compare your loop with Polars on the same file, and write down the numbers you measure"
  - "Send a webhook when a job finishes"
run: ["uv run fastapi dev src/cleaner/main.py", "uv run python -m cleaner.worker   # in a second terminal"]
---

## How it fits together

```flow TB "The upload returns at once, and a worker does the slow part"
u[Upload] -> api*[API]: file
api -> store[Save file|and a job row]
api --> u: job id
w[Worker] -> store: next waiting job
w -> rules[Check each row]
rules -> ok+[Clean rows]
rules -> bad[Rejected|line and reason]
```

## Folder structure

```text
data-service/
├── pyproject.toml
├── src/cleaner/
│   ├── main.py           # routes
│   ├── rules.py          # one raw row in, a clean row or a reason out
│   ├── pipeline.py       # generator over the file
│   ├── jobs.py           # job table and locking
│   └── worker.py
├── samples/              # the ugly files
└── tests/
```
