---
title: API automation toolkit
description: A reusable Python package and command-line tool that moves data between two systems and can safely be run again.
problem: "Copying records between systems by hand is slow, and the quick scripts that replace it tend to break on the first timeout or create duplicates on the second run."
usecase: "Nightly syncs, such as form signups into a CRM, GitHub issues into a spreadsheet, or a weekly report emailed to a team."
level: intermediate
hours: 8 to 12 hours
requires: [functions-modules-oop, files-apis-automation, testing-quality]
stack: [Python 3.15, uv, httpx, argparse, pytest, SQLite]
requirements:
  - "A reusable API client with timeouts, retries for 429 and 5xx, and pagination"
  - "At least one source and one destination, behind a small shared interface"
  - "It remembers what it has already copied, and a second run adds nothing"
  - "`--dry-run` shows what would happen and changes nothing"
  - "One bad record is logged and skipped, and the exit code shows that something failed"
  - "Secrets come from the environment, and never appear in logs"
steps:
  - { title: Write down the job, text: "One sentence for the source, one for the destination, and one for what makes a record “the same” on both sides. Choose that key carefully, because everything else depends on it." }
  - { title: Build the client, text: "Start from the `ApiClient` in [the files and APIs chapter](chapter:files-apis-automation). Add a `pages()` generator that follows the next-page link, with a limit." }
  - { title: Define the interface, text: "A `Source` gives you records, and a `Destination` accepts one. Use `Protocol`. Write a CSV version of each first, so you can finish the rest offline." }
  - { title: Remember what's done, text: "Keep the copied keys in a small SQLite file. Save after each record, not at the end." }
  - { title: Add the command line, text: "`toolkit sync --dry-run --limit 50 --verbose`. Use exit code 0 for success and 1 when anything was skipped because of an error." }
  - { title: Test the failures, text: "Use `httpx.MockTransport` for a timeout, a 429 with `Retry-After`, and a 400. Then kill the program halfway and run it again." }
result: "Running `uv run toolkit sync` prints a summary such as `copied 18, skipped 2 already done, failed 1`. Running it again prints `copied 0`."
tests:
  - "A second run with the same data copies nothing"
  - "A 503 followed by a 200 succeeds, and a 400 isn't retried"
  - "`--dry-run` never calls the destination"
  - "One failing record doesn't stop the others, and the exit code is 1"
  - "The token doesn't appear in captured logs"
challenges:
  - ["Records without a stable id", "Build a key from fields that don't change, such as a lower-case email. Write down what happens when that field does change."]
  - ["Tests that wait for real retries", "Pass the sleep function in as an argument, and give the test one that does nothing."]
extensions:
  - "Copy changes as well as new records, using an “updated since” filter"
  - "Run it nightly with GitHub Actions, and open an issue when it fails"
  - "Add Salesforce as a destination through its REST API, using a free Developer Edition org"
run: ["cp .env.example .env   # add your token", "uv run --env-file .env toolkit sync --dry-run"]
---

## How it fits together

```flow LR "The core knows nothing about either system"
src[Source|API or CSV] -> core*[Sync|retry, skip, log]
core -> dst[Destination|API or CSV]
core -> db+[done.sqlite|keys already copied]
cli~[Command line] -> core
```

Keep the sync logic free of details about either system. That's what makes it a toolkit and not one more script: a new source is one new class.

## Folder structure

```text
automation-toolkit/
├── pyproject.toml
├── .env.example
├── src/toolkit/
│   ├── cli.py            # arguments and exit codes
│   ├── client.py         # ApiClient: timeouts, retries, pages
│   ├── sync.py           # the loop, and nothing else
│   ├── state.py          # what has been copied
│   ├── sources/          # csv_file.py, github.py
│   └── destinations/     # csv_file.py, ...
└── tests/
```
