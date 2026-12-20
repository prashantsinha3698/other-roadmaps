---
title: Software design and architecture
article: Arranging code so that the next change is easy
description: Coupling, dependency injection, SOLID in plain words, the design patterns Python needs, layers, and refactoring old code safely.
phase: 2
level: advanced
minutes: 360
requires: [functions-modules-oop, testing-quality, advanced-python]
why: You're about to build programs with a database, an API and background jobs. Deciding now where each kind of code lives is far cheaper than moving it later.
objectives:
  - "Spot tight coupling, and loosen it by passing things in"
  - "Apply the SOLID ideas without turning everything into a class"
  - "Use the few design patterns that earn their place in Python"
  - "Change untested old code without breaking it"
outcome: You can look at a 500-line module, say what's wrong with its shape, and improve it in small, safe steps.
topics: [Cohesion, Coupling, Dependency injection, SOLID, Strategy, Registry, Adapter, Repository, Layers, Domain events, Refactoring, Decision records]
related:
  - { to: "chapter:system-design", why: "The same questions, one level up: services instead of modules." }
  - { to: "project:python-library", why: "A small project where the design of the interface is the main work." }
checked: 2026-12-20
exercise:
  title: Rescue a tangled script
  goal: "Take a script that mixes input, rules and output in one function, and split it without changing what it does."
  steps:
    - "Use your own oldest project, or write a 100-line report function that reads a CSV, calculates, formats and sends an email."
    - "Write a test that saves the complete current output and compares against it. Don't judge whether the output is right."
    - "Move the calculation into pure functions. Run the test after every step."
    - "Pass in the mail sender and the clock, so that nothing is created inside."
    - "Write a one-page decision record: what you chose, what you rejected, and why."
  expected: "The output is identical to the byte. The rules can be tested without a file, a network or today's date."
  hints:
    - "Commit after every step that passes. If a step goes wrong, go back and don't fix forward."
    - "`datetime.now()` hidden in the middle of a function is a dependency too."
  checklist:
    - "No step took longer than about 15 minutes"
    - "The module with the rules imports nothing that talks to the outside"
    - "Adding a second output format touches one place"
  challenge: "Let a colleague or an AI assistant add a feature to both versions, and compare how it went."
---

Design isn't about beautiful diagrams. It's about one question: **when the requirements change, how many files do I have to open?**

## Two words that explain most of it

**Cohesion** means that things which change together live together. **Coupling** means how much one part has to know about another. You want a lot of the first and little of the second.

Here's a function that looks harmless:

```python
def monthly_report():
    rows = sqlite3.connect("/data/shop.db").execute("SELECT ...").fetchall()
    total = sum(r[2] * 1.19 for r in rows if r[1].month == datetime.now().month)
    smtplib.SMTP("mail.example.com").send_message(build_mail(total))
```

To test the one interesting line, the tax calculation, you need a database file, a mail server and the right month. Change the mail provider and you're editing the same function as someone who changes the tax rate.

## Pass things in

**Dependency injection** is a big name for a small habit: a function receives what it needs, and doesn't create it.

```python title="report.py" run
from collections.abc import Callable, Iterable
from dataclasses import dataclass
from datetime import date


@dataclass(frozen=True)
class Sale:
    day: date
    cents: int


def monthly_total(sales: Iterable[Sale], month: date) -> int:
    """The rule. No files, no clock, no network."""
    return sum(s.cents for s in sales if (s.day.year, s.day.month) == (month.year, month.month))


def send_report(sales: Iterable[Sale], today: date, send: Callable[[str], None]) -> None:
    """The glue. It connects the rule to the outside."""
    send(f"Sales for {today:%B %Y}: {monthly_total(sales, today) / 100:.2f}")


sales = [Sale(date(2026, 11, 30), 500), Sale(date(2026, 12, 1), 1250), Sale(date(2026, 12, 9), 750)]
outbox: list[str] = []
send_report(sales, date(2026, 12, 20), outbox.append)
print(outbox)
```
```text
['Sales for December 2026: 20.00']
```

Testing now takes a list. No mocking library, no patching. If a test needs five patches to get started, that's the design telling you something.

This shape has a name, **functional core, imperative shell**: decisions in pure functions in the middle, and everything that touches the world in a thin layer around it.

## SOLID, in plain words

Five principles with grand names. In Python they come down to this:

| Letter | In plain words | In practice |
|---|---|---|
| **S**ingle responsibility | One reason to change | Tax rules and email layout don't share a class |
| **O**pen/closed | Add behaviour without editing what works | A new export format is a new function, not another `elif` |
| **L**iskov substitution | A subclass must keep the parent's promises | If `save()` never raises in the parent, it shouldn't in the child |
| **I**nterface segregation | Ask for no more than you need | Take an `Iterable`, not a whole `Database` |
| **D**ependency inversion | Rules don't depend on details | Business code knows a `Protocol`. The S3 client implements it |

They're warnings, not laws. A class with one method and an interface with one implementation, added "for later", is extra work without a benefit.

## Patterns worth knowing

The famous book of design patterns was written for languages without functions as values. In Python, many of them shrink to a line or two.

**Strategy** means choosing a behaviour while the program runs. Pass a function. `sorted(items, key=...)` is the strategy pattern.

**Registry** replaces a growing `if`/`elif` chain:

```python title="exporters.py" run
import csv
import io
import json
from collections.abc import Callable

type Exporter = Callable[[list[dict]], str]
EXPORTERS: dict[str, Exporter] = {}


def exporter(name: str) -> Callable[[Exporter], Exporter]:
    def register(func: Exporter) -> Exporter:
        EXPORTERS[name] = func
        return func
    return register


@exporter("json")
def to_json(rows: list[dict]) -> str:
    return json.dumps(rows)


@exporter("csv")
def to_csv(rows: list[dict]) -> str:
    out = io.StringIO()
    writer = csv.DictWriter(out, fieldnames=list(rows[0]), lineterminator="\n")
    writer.writeheader()
    writer.writerows(rows)
    return out.getvalue().strip()


def export(rows: list[dict], kind: str) -> str:
    if kind not in EXPORTERS:
        raise ValueError(f"unknown format {kind!r}, choose from {sorted(EXPORTERS)}")
    return EXPORTERS[kind](rows)


rows = [{"item": "pen", "qty": 2}]
print(export(rows, "json"))
print(export(rows, "csv"))
```
```text
[{"item": "pen", "qty": 2}]
item,qty
pen,2
```

A third format is a new function in a new file. The function `export` never changes again.

**Adapter** wraps somebody else's interface in the one you want. Every call to a payment provider goes through your own `PaymentGateway`, with your names and your errors. When you change provider, you rewrite one file.

**Repository** hides where data is stored behind methods such as `get` and `add`. It's useful when the rules are complicated, and superfluous when the app only saves and loads.

**Singleton** is the one to avoid. A Python module is already loaded once. An object created at start-up and passed around is easier to test.

## Layers

```flow TB "Arrows point towards the rules, never away from them"
web[Routes, command line|talk to people] -> app*[Services|one function per use case]
app -> dom+[Domain|rules and data, no imports from outside]
db[Database, email, other APIs] -> dom: implement its protocols
```

The test is simple: can you import the domain code without installing FastAPI or SQLAlchemy? If you can, the rules survive a change of framework, and the tests run in milliseconds.

For a small app, three files are enough: `routes.py`, `services.py`, `models.py`. Add more when a file gets hard to find your way around in, not before.

Arrange larger projects **by topic**, so `orders/`, `payments/` and `customers/`, each with its own routes and models. Folders called `utils` and `helpers` collect everything nobody could name.

A single well-arranged application, a **modular monolith**, is the right choice for nearly every new project. Microservices solve the problem of many teams. They bring networks, partial failures and harder debugging with them.

## Changing old code

You'll spend more time changing code than writing it. Code without tests needs a particular order:

1. **Record what it does now.** Write tests that capture the current output, mistakes included. These are **characterisation tests**.
2. **Find a seam:** a place where you can pass something in, such as a clock or a connection.
3. **Take tiny steps.** Rename, extract, move. Tests after each one, then commit.
4. **Never mix** a refactoring with a change in behaviour in one commit. A reviewer can check either, but not both at once.

Signs that a piece of code needs it: a function you scroll through, the same `if` in four places, a boolean argument that changes everything, a change that always touches the same five files.

## Write down the why

The code shows what you decided. Nobody will remember the reason in a year, and neither will you. Keep a folder of short **decision records** in the repository, with half a page each: the situation, the decision, the alternatives, the consequences. "We use PostgreSQL full-text search and not Elasticsearch, because we have 40,000 documents and one person to run it."

## Common mistakes

- **Abstracting after the first example.** Wait for the third. Two similar pieces of code are cheaper than one wrong abstraction.
- **Deep inheritance.** Reading five classes to understand one method is slow. Put objects together instead.
- **Rewriting from scratch.** The old code knows a hundred special cases that nobody wrote down.
- **Copying a big company's architecture.** They have a thousand engineers and other problems.

## Trade-offs

Every layer and every interface costs the reader one more jump. A script that runs once needs none of this. An application that five people will change for three years needs most of it. Let the expected lifetime and the number of people decide.

## Summary

- Keep rules away from input and output, and pass dependencies in.
- Prefer functions and small protocols to class hierarchies.
- Let dependencies point towards the rules.
- Refactor in small steps, with tests that record today's behaviour.

## References

- [Architecture Patterns with Python](https://www.cosmicpython.com/), free to read online
- [Refactoring.Guru: design patterns](https://refactoring.guru/design-patterns/python), with Python examples
- [Architecture decision records](https://adr.github.io/)
- [The Twelve-Factor App](https://12factor.net/)
