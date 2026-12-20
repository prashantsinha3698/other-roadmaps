---
title: Testing, debugging and code quality
article: Testing and debugging Python with confidence
description: Write tests with pytest that catch real mistakes, find bugs in a methodical way, and let tools handle formatting, linting and type checks.
phase: 2
level: intermediate
minutes: 300
requires: [functions-modules-oop, files-apis-automation]
why: From here on your programs have more parts than you can keep in your head. Tests are how you change one part and know that the others still work.
objectives:
  - "Write pytest tests that describe behaviour, including the awkward cases"
  - "Use fixtures and fakes so tests never touch the network"
  - "Track down a bug by narrowing it, instead of guessing"
  - "Automate formatting, linting and type checks"
outcome: You can change code you wrote three months ago without holding your breath.
topics: [Debugging, Logging, Unit testing, pytest, Fixtures, Mocking, Coverage, Type checking, Formatting, Linting, Clean code, Git, Version control]
related:
  - { to: "chapter:packaging-deployment", why: "Run these same checks on every push." }
  - { to: "chapter:claude-developer/evaluation-security", why: "How testing changes when the output is different each time." }
versions: pytest 9, Ruff 0.17 and mypy 2
checked: 2026-12-15
exercise:
  title: Test the code you already have
  goal: "Take the sync script or the bill splitter from an earlier chapter and put it under test."
  steps:
    - "Add the tools with `uv add --dev pytest pytest-cov ruff mypy`."
    - "Write at least five tests: two normal cases, two edge cases, and one that expects an error."
    - "Use `@pytest.mark.parametrize` for cases that differ only in their data."
    - "Break the code on purpose, by changing a `<` to `<=`, and check that a test fails. If none does, add one."
    - "Run `ruff check`, `ruff format` and `mypy`, and fix what they report."
  expected: "`uv run pytest` passes in under a second, and your deliberate bug made at least one test fail."
  hints:
    - "If something is hard to test, it's usually doing two jobs. Split it, then test the part that makes decisions."
    - "`tmp_path` is a built-in fixture that gives you an empty folder for each test."
  checklist:
    - "No test needs a network connection or a certain order"
    - "Test names say what should happen"
    - "You've seen each test fail at least once"
    - "All four tools pass"
  challenge: "Run `pytest --cov --cov-report=term-missing`. Look at the lines that aren't covered, and decide which are worth a test. Not all of them are."
---

You already test your code. You run it, look at the output, and decide it's right. An automated test does the same thing, except that it remembers the check and repeats it in milliseconds each time you change something.

## Your first useful test

```python title="pricing.py"
def shipping(weight_kg: float, express: bool = False) -> int:
    """Cost in rupees. Free under 0.5 kg unless express."""
    if weight_kg <= 0:
        raise ValueError("weight must be positive")
    base = 0 if weight_kg < 0.5 else 40 + int(weight_kg) * 10
    return base + 100 if express else base
```

```python title="test_pricing.py" test
import pytest

from pricing import shipping


@pytest.mark.parametrize(
    ("weight", "express", "expected"),
    [
        (0.4, False, 0),
        (0.5, False, 40),      # right on the boundary
        (2.9, False, 60),
        (0.4, True, 100),
    ],
)
def test_shipping_cost(weight, express, expected):
    assert shipping(weight, express) == expected


def test_rejects_zero_weight():
    with pytest.raises(ValueError, match="positive"):
        shipping(0)
```

Run `uv run pytest`. It finds files named `test_*.py` and functions named `test_*`. A plain `assert` is all you need. When one fails, pytest shows both values.

The row marked as a boundary is the valuable one. Bugs gather at edges: zero, one, empty, exactly the limit, one past it. A test for 0.4 and another for 0.3 tells you almost nothing new.

## What makes a test worth having

Test what the code **promises**, not how it does it. If you rewrite `shipping` with a lookup table and the answers are the same, the tests should still pass. Tests tied to the inside break every time you tidy up, and people stop trusting them.

And make sure each test *can* fail. Break the code, see red, undo it. A test that has never failed might be checking nothing.

## Fixtures: setup you can share

A fixture prepares something for a test. A test asks for it by naming it as an argument.

```python title="notes.py"
import json
from pathlib import Path


class NoteStore:
    def __init__(self, path: Path) -> None:
        self.path = path

    def all(self) -> list[str]:
        return json.loads(self.path.read_text()) if self.path.exists() else []

    def add(self, text: str) -> None:
        self.path.write_text(json.dumps([*self.all(), text]))
```

```python title="test_notes.py" test
import pytest

from notes import NoteStore


@pytest.fixture
def store(tmp_path):
    return NoteStore(tmp_path / "notes.json")


def test_starts_empty(store):
    assert store.all() == []


def test_keeps_order(store):
    store.add("first")
    store.add("second")
    assert store.all() == ["first", "second"]
```

Each test gets its own store in its own temporary folder, so neither can affect the other. `tmp_path` comes with pytest, and the folders are cleaned up for you.

## Faking the outside world

A test that calls a real API is slow, fails when their server is down, and can't easily show you what happens on a 500. So replace the edge.

The cleanest way is to **pass the dependency in**. Then the test passes something else:

```python title="weather.py"
import httpx


def describe(city: str, http: httpx.Client) -> str:
    response = http.get("/now", params={"city": city})
    if response.status_code == 404:
        return f"No data for {city}"
    response.raise_for_status()
    return f"{city}: {response.json()['temp']} degrees"
```

```python title="test_weather.py" test
import httpx
import pytest

from weather import describe


def client(status: int, body: dict | None = None) -> httpx.Client:
    reply = httpx.MockTransport(lambda request: httpx.Response(status, json=body or {}))
    return httpx.Client(transport=reply, base_url="https://weather.test")


def test_describes_the_temperature():
    assert describe("Pune", client(200, {"temp": 31})) == "Pune: 31 degrees"


def test_unknown_city_is_not_an_error():
    assert describe("Atlantis", client(404)) == "No data for Atlantis"


def test_server_errors_are_not_hidden():
    with pytest.raises(httpx.HTTPStatusError):
        describe("Pune", client(500))
```

When you can't pass it in, `unittest.mock.patch` or pytest's `monkeypatch` can swap something from outside. Use them sparingly. A test that patches five things mostly tests the patches, and a fake that doesn't behave like the real API gives you a green tick and a broken program. Keep one or two slower tests that use the real thing, and run them separately.

## Coverage, and what it can't tell you

`uv run pytest --cov` reports which lines your tests ran. Low coverage is a real warning. High coverage isn't proof of anything, because a line can run without anyone checking its result. Use it to find forgotten corners, not as a score to push to 100.

## Debugging, step by step

When something's wrong, the temptation is to change things until it works. This is slower than it feels. Try this instead:

```flow TB "Narrow it down, then fix it once"
a[Reproduce it|same input, same failure] -> b[Read the whole error]
b -> c*[Halve the problem|which half is wrong?]
c --> c: repeat
c -> d[Say the cause out loud]
d -> e[Write a failing test]
e -> f+[Fix it, test passes]
```

Halving is the part people skip. If data goes through five steps and comes out wrong, look at it after step three. Right there? The problem is in four or five. Two checks beat reading everything.

To look inside, use `breakpoint()` or the debugger in your editor. For problems that only happen on a server, you can't pause anything, so rely on logs:

```python title="logs.py" run
import logging
import sys

logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s", stream=sys.stdout)
log = logging.getLogger("import")

row = {"id": 81, "amount": "12,50"}
log.debug("raw row: %s", row)          # hidden at INFO level
try:
    float(row["amount"])
except ValueError:
    log.error("row %s has a bad amount: %r", row["id"], row["amount"])
```
```text
ERROR import: row 81 has a bad amount: '12,50'
```

A good log line has the id of the thing that failed. "Error processing row" tells you nothing at 2 a.m.

The last step before the fix matters most: write a test that fails because of the bug. It proves that you understood it, and it stops the bug from coming back.

## Let tools argue about style

```toml title="pyproject.toml"
[tool.ruff]
line-length = 100

[tool.ruff.lint]
select = ["E", "F", "I", "B", "UP"]

[tool.mypy]
strict = true

[tool.pytest.ini_options]
testpaths = ["tests"]
```

- **Ruff** formats your code (`ruff format`) and finds likely mistakes (`ruff check --fix`): unused imports, the mutable default trap, and hundreds more.
- **mypy** reads your type hints and finds mismatches, such as using a value that might be `None`. `strict` is easy in a new project and painful in an old one, so add it folder by folder there.

Here's the kind of thing a type checker catches before any test runs:

```python
def find_user(user_id: int) -> str | None: ...

find_user(7).upper()
# error: Item "None" of "str | None" has no attribute "upper"
```

## Enough Git to be safe

```bash
git switch -c fix-shipping-boundary
git add pricing.py tests/test_pricing.py
git commit -m "Charge shipping from exactly 0.5 kg"
git push -u origin fix-shipping-boundary
```

Commit small, finished pieces, with the test next to the change. The message should say what's different and why, since the code already shows how. If a bug turns up later, `git bisect` can find the commit that caused it, by halving the history in the same way you halve a problem.

## Trade-offs

Tests cost time to write and to maintain. For a script you'll run once, they're not worth it. For anything that handles money, changes data, or is used by other people, they pay for themselves the first time you change something. In between, start with the function that would cause the most trouble if it were wrong.

## Summary

- Test promises and boundaries, not the inside.
- Pass dependencies in, and tests become easy.
- Debug by halving, and write the failing test before the fix.
- Let Ruff and mypy handle what tools are better at.

## References

- [pytest: get started](https://docs.pytest.org/en/stable/getting-started.html) and [fixtures](https://docs.pytest.org/en/stable/how-to/fixtures.html)
- [Ruff](https://docs.astral.sh/ruff/) and [mypy](https://mypy.readthedocs.io/en/stable/)
- [`pdb`: the Python debugger](https://docs.python.org/3/library/pdb.html)
- [Pro Git, the free book](https://git-scm.com/book/en/v2)
