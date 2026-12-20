---
title: Files, APIs, JSON and automation
article: Working with REST APIs and automation using Python
description: Read and write files safely, call web APIs with timeouts and retries, keep secrets out of your code, and turn it all into a script you can schedule.
phase: 2
level: intermediate
minutes: 330
requires: [functions-modules-oop]
why: This is where Python starts saving you time. It's also the base for later chapters, because an AI or database call is just another thing that can be slow or fail.
objectives:
  - "Read and write text, CSV and JSON without losing data"
  - "Call a REST API with authentication, timeouts and sensible retries"
  - "Keep secrets in environment variables"
  - "Write an automation script that logs what it did and is safe to run twice"
outcome: You can connect two systems with a script and trust it to run while you're asleep.
topics: [File handling, CSV, JSON, Environment variables, HTTP, REST APIs, HTTPX and Requests, Authentication, Responses, Error handling, Logging, Automation scripts]
related:
  - { to: "chapter:claude-developer/python-apps", why: "The same client, timeout and retry ideas, applied to an LLM API." }
  - { to: "chapter:agentic-ai/tool-calling", why: "An agent's tools are API calls like these, chosen by a model." }
versions: httpx 0.29
checked: 2026-12-15
exercise:
  title: Your first reliable sync script
  goal: "Fetch records from a public API, save them as CSV, and make the script safe to run again and again."
  steps:
    - "Pick an API that needs no key, such as `https://api.github.com/repos/python/cpython/issues?per_page=20`."
    - "Write a function that fetches one page with a timeout, and raises for a bad status."
    - "Save the id, title and creation date to `issues.csv` with `csv.DictWriter`."
    - "On the next run, add only the ids that aren't in the file yet."
    - "Log how many records were fetched, added and skipped."
  expected: "The first run adds 20 rows. Running it again straight away adds 0, and the file doesn't change."
  hints:
    - "Read the existing ids into a set before you fetch."
    - "Open CSV files with `newline=\"\"`, or Windows will put blank lines between rows."
  checklist:
    - "Every request has a timeout"
    - "Turning off your network gives one clear log line, not a traceback"
    - "Running it twice never creates duplicates"
    - "Nothing secret is in the source"
  challenge: "Follow the `Link` header to fetch every page, with a limit so a mistake can't fetch thousands."
---

Most useful scripts have the same shape: get data from one place, change it a bit, and put it somewhere else. The happy path takes ten minutes to write. The rest of this chapter is about what happens when the network is slow, the file is half written, or the script runs twice.

## Files: text, CSV and JSON

`pathlib` is the modern way to work with paths. It handles the slash differences between Windows and everything else.

```python title="files.py" run
import csv
import json
from pathlib import Path

folder = Path("data")
folder.mkdir(exist_ok=True)

rows = [{"id": 1, "city": "Pune"}, {"id": 2, "city": "Zürich"}]

with (folder / "cities.csv").open("w", newline="", encoding="utf-8") as f:
    writer = csv.DictWriter(f, fieldnames=["id", "city"])
    writer.writeheader()
    writer.writerows(rows)

with (folder / "cities.csv").open(newline="", encoding="utf-8") as f:
    loaded = list(csv.DictReader(f))

print(loaded[0])
print(json.dumps(rows[1], ensure_ascii=False))
```
```text
{'id': '1', 'city': 'Pune'}
{"id": 2, "city": "Zürich"}
```

Look at the first line of output. The id went in as a number and came back as the text `'1'`. **CSV has no types.** JSON does: numbers, strings, true, false, null, lists and objects. It has no dates though, so those travel as text, like `"2026-12-15"`.

`with` closes the file even if an error happens halfway. And always pass `encoding="utf-8"`. Leaving it out used to mean a different default on Windows, and plenty of people still run those versions.

### Don't leave half a file behind

If your script dies while writing, the old file is gone and the new one is incomplete. Write to a temporary name, then rename. The rename either happens fully or not at all:

```python title="safe_write.py" run
import json
from pathlib import Path


def save_json(path: Path, data: object) -> None:
    temp = path.with_suffix(".tmp")
    temp.write_text(json.dumps(data, indent=2), encoding="utf-8")
    temp.replace(path)


save_json(Path("state.json"), {"last_id": 42})
print(Path("state.json").read_text(encoding="utf-8"))
```
```text
{
  "last_id": 42
}
```

## HTTP in five minutes

A REST API is a set of URLs you send requests to. Each request has a method, a URL, headers and sometimes a body. Each response has a status code, headers and usually JSON.

| Status | Meaning | What your script should do |
|---|---|---|
| 200, 201, 204 | It worked | Carry on |
| 400, 422 | Your request is wrong | Fix the code. Retrying won't help |
| 401, 403 | Not signed in, or not allowed | Check the key and its permissions |
| 404 | Not there | Often a normal answer. Handle it |
| 429 | Too many requests | Wait, then retry |
| 500 to 504 | Their side failed | Wait, then retry a few times |

## A client that expects trouble

`requests` is the library in most tutorials, and it's fine. This roadmap uses **httpx**, which has nearly the same interface, a default timeout, and an async version you'll need later. Install it with `uv add httpx`.

```python title="api_client.py" run
import logging
import sys
import time

import httpx

log = logging.getLogger("api")
RETRY = {429, 500, 502, 503, 504}


class ApiClient:
    def __init__(self, base_url: str, token: str, transport: httpx.BaseTransport | None = None) -> None:
        self._http = httpx.Client(
            base_url=base_url,
            headers={"Authorization": f"Bearer {token}"},
            timeout=httpx.Timeout(10.0, connect=5.0),
            transport=transport,
        )

    def get(self, path: str, *, attempts: int = 3, pause: float = 0.5, **params: str | int) -> dict:
        for attempt in range(1, attempts + 1):
            try:
                response = self._http.get(path, params=params)
            except httpx.TransportError as error:      # timeouts, DNS, refused connections
                problem = type(error).__name__
                if attempt == attempts:
                    raise
                wait = pause * 2 ** (attempt - 1)
            else:
                if response.status_code not in RETRY or attempt == attempts:
                    response.raise_for_status()
                    return response.json()
                problem = str(response.status_code)
                wait = float(response.headers.get("Retry-After", pause * 2 ** (attempt - 1)))
            log.warning("attempt %d failed (%s), waiting %.1fs", attempt, problem, wait)
            time.sleep(wait)
        raise AssertionError("unreachable")


if __name__ == "__main__":
    logging.basicConfig(level=logging.WARNING, format="%(levelname)s %(message)s", stream=sys.stdout)
    replies = iter([httpx.Response(503), httpx.Response(200, json={"id": 7, "name": "Asha"})])
    fake = httpx.MockTransport(lambda request: next(replies))
    client = ApiClient("https://api.example.com", token="test", transport=fake)
    print(client.get("/users/7", pause=0.1))
```
```text
WARNING attempt 1 failed (503), waiting 0.1s
{'id': 7, 'name': 'Asha'}
```

The example runs without a network, because `MockTransport` plays the part of the server: it fails once, then answers. Take `transport=fake` away and it talks to the real internet. You'll use the same trick for tests in the next chapter.

Five decisions in there are worth copying:

1. **One `Client`, reused.** It keeps the connection open between calls, which is much faster than reconnecting each time.
2. **A timeout on everything.** With none, one stuck server can hang your script for ever. `requests` has no default timeout, so there you must pass one.
3. **Retry only what might work next time.** A 400 fails the same way each time.
4. **Wait longer after each failure**, and respect `Retry-After` if the server sends it.
5. **`raise_for_status()`**. Without it, an error page looks like a successful response until something odd happens three functions later.

```flow TB "What get() does with each answer"
req[GET /users/7] -> st*[Status?]
st -> ok+[Return the JSON]: 2xx
st -> wait[Wait 0.5s, 1s, 2s]: 429, 5xx, timeout
st -> stop[Raise an error]: other 4xx
wait --> req: attempts left
wait --> stop: none left
```

> [!WARNING]
> Only retry automatically if doing the request twice is harmless. GET is safe. A `POST /payments` that timed out may have worked, and a retry would charge someone twice. Good APIs let you send an **idempotency key** so the server can spot the repeat.

## Secrets stay out of the code

A key in your source ends up in Git, and then it's public for as long as the history exists. Read it from the environment instead:

```python title="settings.py" run
import os


def require(name: str) -> str:
    value = os.environ.get(name)
    if not value:
        raise SystemExit(f"Set the {name} environment variable first.")
    return value


os.environ["CRM_TOKEN"] = "demo"        # only for this example
print(len(require("CRM_TOKEN")))
```
```text
4
```

For local work, put `CRM_TOKEN=...` in a file called `.env`, add `.env` to `.gitignore`, and run `uv run --env-file .env sync.py`. Commit a `.env.example` with the names and no values. If a key ever does reach Git, deleting the line isn't enough. Cancel the key and create a new one.

The common ways to authenticate, roughly from simplest to strongest:

| Method | What you send | Seen in |
|---|---|---|
| API key | A fixed secret in a header | Most developer APIs |
| Bearer token | A token that expires | APIs behind a login |
| OAuth 2.0 | A token the user approved, with limited permissions | Google, Salesforce, GitHub |

## Automation that behaves

Suppose you copy new signups from a form into a CRM each night. Here's the part that makes it safe to repeat:

```python title="sync.py" run
import json
import logging
import sys
from pathlib import Path

logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s", stream=sys.stdout)
log = logging.getLogger("sync")
STATE = Path("synced.json")


def sync(signups: list[dict], create_contact) -> int:
    done = set(json.loads(STATE.read_text())) if STATE.exists() else set()
    added = 0
    for signup in signups:
        if signup["id"] in done:
            continue
        try:
            create_contact(signup)
        except Exception:
            log.exception("signup %s failed, will retry next run", signup["id"])
            continue
        done.add(signup["id"])
        STATE.write_text(json.dumps(sorted(done)))
        added += 1
    log.info("added %d, skipped %d", added, len(signups) - added)
    return added


signups = [{"id": 1, "email": "asha@example.com"}, {"id": 2, "email": "ravi@example.com"}]
sync(signups, create_contact=lambda signup: None)
sync(signups, create_contact=lambda signup: None)
```
```text
INFO added 2, skipped 0
INFO added 0, skipped 2
```

The word for this is **idempotent**: running it again changes nothing. Saving after each record means a crash at number 500 doesn't repeat the first 499. One bad record is logged and skipped, so it doesn't stop the rest. That broad `except Exception` would be wrong in a library, and it's right here, at the top of a batch job, *because* it logs the full error.

To run it every night, use what your system has: cron on Linux, Task Scheduler on Windows, or a scheduled GitHub Actions workflow if it doesn't need your own network.

Use `logging` rather than `print` in anything that runs unattended. You get levels and timestamps, and can send it to a file without changing the code. Just don't log tokens or whole customer records.

## Common mistakes

- **Trusting the response shape.** `data["user"]["email"]` fails the day a user has no email. Use `.get()`, or validate with Pydantic as in [the FastAPI chapter](chapter:fastapi).
- **Forgetting pagination.** Many APIs return 20 or 100 records and a pointer to the next page. Your test account has 12, so it looks fine until it isn't.
- **Building URLs by joining strings.** A space or `&` in a value breaks them. Pass `params=` instead.
- **Turning off certificate checks** with `verify=False` to make an error go away. Anyone on the path can then read and change the traffic.

## When a script isn't enough

A script on your laptop is fine for one person's job. If others rely on it, they'll need to know when it fails, and who runs it when you're away. If it must react within seconds, look at webhooks rather than checking every minute. And before writing one at all, check whether the two systems already have an integration. The best script is sometimes none.

## Summary

- `pathlib`, `with` and `encoding="utf-8"` for every file. Write to a temporary name, then rename.
- Timeout on every request. Retry 429, 5xx and network errors only, with growing waits.
- Secrets come from the environment.
- Remember what you've done, so that running twice is harmless.

## References

- [HTTPX documentation](https://www.python-httpx.org/)
- [`pathlib`](https://docs.python.org/3/library/pathlib.html), [`csv`](https://docs.python.org/3/library/csv.html) and [`json`](https://docs.python.org/3/library/json.html)
- [Logging how-to](https://docs.python.org/3/howto/logging.html)
- [HTTP response status codes, on MDN](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Status)
