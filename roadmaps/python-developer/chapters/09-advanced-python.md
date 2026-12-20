---
title: Advanced Python
article: The features that libraries are made of
description: Iterators, generators, closures, decorators, context managers, protocols and generics, each built by hand once so that library code stops looking like magic.
phase: 2
level: intermediate
minutes: 480
requires: [functions-modules-oop, testing-quality]
why: You can write programs now. This chapter is about writing the parts that other programs use, and about reading FastAPI, pytest or SQLAlchemy and recognising what they do.
objectives:
  - "Write a generator, and explain when its code runs"
  - "Build a decorator that takes arguments and keeps the function's identity"
  - "Create a context manager that cleans up after an error"
  - "Use special methods, protocols and generics to design a small library"
outcome: You can open a popular library's source, follow it, and write something in the same style.
topics: [Iterators, Generators, Closures, Decorators, functools, Context managers, Special methods, Descriptors, Protocols, Generics, Pattern matching, itertools]
related:
  - { to: "project:python-library", why: "Put these features into a package that other people can install." }
  - { to: "chapter:fastapi", why: "Routes are decorators, and dependencies with `yield` are context managers." }
versions: Python 3.15
checked: 2026-12-20
exercise:
  title: Build your own small toolkit
  goal: "Write four reusable tools with no dependencies, each with type hints and tests."
  steps:
    - "`batched_by(items, key)`: a generator that yields groups of neighbouring items with the same key, without loading everything."
    - "`@timed(limit=0.5)`: a decorator that logs a warning when a call takes longer than the limit."
    - "`temporary_env(**values)`: a context manager that sets environment variables and puts the old values back, even after an error."
    - "`Money`: a class that supports `+`, `==`, `<`, hashing and a readable `repr`, and refuses to add two currencies."
    - "Compare your versions with `itertools.groupby`, `functools.total_ordering` and pytest's `monkeypatch`."
  expected: "All four pass their tests. `help(decorated_function)` still shows the original name and docstring."
  hints:
    - "Decorators that take arguments have three levels: the arguments, the function, the call."
    - "In a context manager made with `@contextmanager`, the clean-up belongs in `finally`."
  checklist:
    - "The generator works on an endless input if you only take five groups"
    - "The old environment comes back when the block raises"
    - "Adding EUR to USD raises a `TypeError` or `ValueError` with a clear message"
    - "mypy accepts the whole file in strict mode"
  challenge: "Make `@timed` work on `async def` functions as well."
---

None of this is needed to write a working program. All of it is needed to understand why `@app.get("/")` works, why `with open(...)` is safe, and how a file bigger than your memory can be read in a `for` loop.

## What a `for` loop really does

`for x in things` calls `iter(things)` to get an **iterator**, then calls `next()` on it until it raises `StopIteration`. That's the whole protocol. Anything that follows it works in a loop, in `list()`, in `sum()` and in unpacking.

Writing that by hand takes a class with two methods. A **generator** gives you the same in a few lines:

```python title="generators.py" run
from collections.abc import Iterator


def countdown(n: int) -> Iterator[int]:
    print("started")
    while n > 0:
        yield n
        n -= 1
    print("finished")


numbers = countdown(3)
print("nothing has run yet")
print(next(numbers))
print(list(numbers))
print(list(numbers))
```
```text
nothing has run yet
started
3
finished
[2, 1]
[]
```

Two things surprise people. Calling the function runs none of its code; it only starts with the first `next()`. And a generator can be used **once**: the last line is empty, because there's nothing left.

Each `yield` pauses the function and keeps its variables. So you can connect generators in a row, and only one item at a time is in memory:

```python title="pipeline.py" run
from collections.abc import Iterable, Iterator
from itertools import islice


def numbers() -> Iterator[int]:
    n = 0
    while True:                 # endless, and that's fine
        yield n
        n += 1


def even(items: Iterable[int]) -> Iterator[int]:
    return (n for n in items if n % 2 == 0)


def squares(items: Iterable[int]) -> Iterator[int]:
    for n in items:
        yield n * n


print(list(islice(squares(even(numbers())), 5)))
```
```text
[0, 4, 16, 36, 64]
```

Nothing is calculated until `list` asks for it. Look through [`itertools`](https://docs.python.org/3/library/itertools.html) before you write your own: `islice`, `chain`, `batched`, `groupby` and `pairwise` cover most needs.

## Functions that remember: closures

A function defined inside another can use the outer function's variables, even after the outer one has returned. That's a **closure**.

```python title="closures.py" run
def counter():
    count = 0

    def add() -> int:
        nonlocal count
        count += 1
        return count

    return add


clicks, views = counter(), counter()
clicks()
clicks()
print(clicks(), views())

late = [lambda: i for i in range(3)]
fixed = [lambda i=i: i for i in range(3)]
print([f() for f in late], [f() for f in fixed])
```
```text
3 1
[2, 2, 2] [0, 1, 2]
```

The second half is a classic trap and a favourite interview question. A closure keeps the **variable**, not the value it had. All three functions look at the same `i`, which ended as 2. The default argument copies the value at the moment the function is created.

## Decorators

A decorator takes a function and returns one to use in its place. `@retry` above `def fetch` means `fetch = retry(fetch)`, and nothing more.

```python title="retry.py" run
import functools
import time
from collections.abc import Callable


def retry[**P, R](times: int, on: type[Exception]) -> Callable[[Callable[P, R]], Callable[P, R]]:
    def decorate(func: Callable[P, R]) -> Callable[P, R]:
        @functools.wraps(func)
        def wrapper(*args: P.args, **kwargs: P.kwargs) -> R:
            for attempt in range(1, times + 1):
                try:
                    return func(*args, **kwargs)
                except on as error:
                    if attempt == times:
                        raise
                    print(f"attempt {attempt} failed: {error}")
                    time.sleep(0.01 * 2**attempt)
            raise AssertionError("unreachable")

        return wrapper

    return decorate


answers = iter([ConnectionError("no route"), ConnectionError("timed out"), "42"])


@retry(times=3, on=ConnectionError)
def fetch() -> str:
    """Get the answer."""
    answer = next(answers)
    if isinstance(answer, Exception):
        raise answer
    return answer


print(fetch())
print(fetch.__name__, "-", fetch.__doc__)
```
```text
attempt 1 failed: no route
attempt 2 failed: timed out
42
fetch - Get the answer.
```

Read it from the outside in. `retry(...)` receives the settings. `decorate` receives the function. `wrapper` runs at each call. `functools.wraps` copies the name and docstring across; leave it out and every decorated function is called `wrapper` in your logs.

`**P` and `R` are type parameters. They tell the type checker that the decorated function takes the same arguments and returns the same type as the original.

You'll use ready-made decorators more often than you write them: `@functools.cache` remembers results, `@property` turns a method into an attribute, `@dataclass` writes `__init__` and others for you. Be careful with `cache` on methods. It keeps every object it has seen alive.

## Context managers

Any resource that must be given back belongs in a `with` block: files, locks, connections, temporary changes.

```python title="contexts.py" run
from collections.abc import Iterator
from contextlib import contextmanager


@contextmanager
def transaction(store: dict[str, int]) -> Iterator[dict[str, int]]:
    backup = dict(store)
    try:
        yield store
    except Exception:
        store.clear()
        store.update(backup)
        print("rolled back")
        raise
    finally:
        print("closed")


balances = {"asha": 100}
try:
    with transaction(balances) as accounts:
        accounts["asha"] -= 500
        if accounts["asha"] < 0:
            raise ValueError("not enough money")
except ValueError as error:
    print(error, balances)
```
```text
rolled back
closed
not enough money {'asha': 100}
```

What's before `yield` is the setup. What's after it is the clean-up, and `finally` guarantees that it runs. The class form does the same with `__enter__` and `__exit__`. FastAPI's dependencies and pytest's fixtures use exactly this shape.

## Special methods

`len(x)`, `x + y`, `x[0]` and `x == y` all call methods with double underscores on your object. Implement the ones that make sense, and your class behaves like a built-in:

```python title="money.py" run
from dataclasses import dataclass
from functools import total_ordering


@total_ordering
@dataclass(frozen=True, slots=True)
class Money:
    cents: int
    currency: str = "EUR"

    def _check(self, other: "Money") -> None:
        if self.currency != other.currency:
            raise ValueError(f"can't mix {self.currency} and {other.currency}")

    def __add__(self, other: object) -> "Money":
        if not isinstance(other, Money):
            return NotImplemented
        self._check(other)
        return Money(self.cents + other.cents, self.currency)

    def __lt__(self, other: "Money") -> bool:
        self._check(other)
        return self.cents < other.cents

    def __str__(self) -> str:
        return f"{self.cents / 100:.2f} {self.currency}"


prices = [Money(1999), Money(250), Money(1000)]
print(sum(prices, Money(0)), "| cheapest:", min(prices))
print({Money(250): "coffee"}[Money(250)])
try:
    Money(1) + 5
except TypeError as error:
    print(error)
```
```text
32.49 EUR | cheapest: 2.50 EUR
coffee
unsupported operand type(s) for +: 'Money' and 'int'
```

`frozen=True` makes it unchangeable and therefore usable as a dictionary key. `slots=True` saves memory and turns a misspelled attribute into an error. Returning `NotImplemented` lets Python try the other operand and then raise a proper `TypeError`.

Money is stored in whole cents on purpose. `0.1 + 0.2` isn't exactly `0.3` in binary floating point. Use integers or `decimal.Decimal` for money, always.

## Protocols and generics

Python usually doesn't care what type an object is, only what it can do. A **Protocol** writes that expectation down, so that the type checker can verify it:

```python title="protocols.py" check
from typing import Protocol


class Storage(Protocol):
    def save(self, key: str, data: bytes) -> None: ...
    def load(self, key: str) -> bytes: ...


class MemoryStorage:
    def __init__(self) -> None:
        self._items: dict[str, bytes] = {}

    def save(self, key: str, data: bytes) -> None:
        self._items[key] = data

    def load(self, key: str) -> bytes:
        return self._items[key]


def archive(text: str, storage: Storage) -> None:
    storage.save("latest", text.encode())


archive("hello", MemoryStorage())


def first[T](items: list[T], default: T) -> T:
    return items[0] if items else default


name: str = first(["asha"], "nobody")
```

`MemoryStorage` never mentions `Storage`. It fits because it has the right methods. In tests you pass the memory version, and in production one that talks to S3. Nothing else changes.

`first[T]` is **generic**: whatever goes in, the checker knows that the same type comes out.

## Attribute access, briefly

`@property` runs a method when you read an attribute. Underneath sits the **descriptor** protocol: an object with `__get__` and `__set__` that lives on a class and controls access to an attribute. You'll rarely write one. Knowing that they exist explains how `Mapped[int]` in SQLAlchemy or a Django model field can react when you assign to it.

**Metaclasses** control how classes themselves are created. `__init_subclass__` does what you want in nearly every case, and it's far easier to read.

## Pattern matching

`match` compares the shape of data and takes it apart in one step. It's at its best with nested data such as events from an API:

```python title="events.py" run
def describe(event: dict) -> str:
    match event:
        case {"type": "payment", "amount": int(amount), "currency": "EUR"} if amount > 10_000:
            return f"large payment of {amount / 100:.0f} euros"
        case {"type": "payment", "amount": int(amount)}:
            return f"payment of {amount}"
        case {"type": "refund", "reason": str(reason)}:
            return f"refund: {reason}"
        case {"type": other}:
            return f"ignored {other}"
        case _:
            return "not an event"


print(describe({"type": "payment", "amount": 25_000, "currency": "EUR", "id": 7}))
print(describe({"type": "refund", "reason": "damaged"}))
print(describe({"type": "login"}), "|", describe({}))
```
```text
large payment of 250 euros
refund: damaged
ignored login | not an event
```

Dictionary patterns ignore extra keys. A plain name in a pattern captures a value and doesn't compare with a variable of that name, which catches everybody once.

## Common mistakes

- **Using a generator twice.** The second loop sees nothing, with no error. Make a list if you need it again.
- **Clever code for its own sake.** A decorator that changes a function's result surprises the next reader. A plain function call is often better.
- **Operators with surprising meanings.** `+` should add. If you need a comment to explain the operator, write a named method.
- **A context manager without `finally`.** It works until the first exception.

## Summary

- `for` calls `iter` and `next`. Generators are the easy way to take part.
- Decorators replace a function with another. Use `functools.wraps` every time.
- Whatever must be given back goes in a `with` block.
- Protocols describe what you need, and leave open who provides it.

## References

- [Functional programming HOWTO](https://docs.python.org/3/howto/functional.html): iterators and generators
- [The Python data model](https://docs.python.org/3/reference/datamodel.html): every special method
- [Descriptor guide](https://docs.python.org/3/howto/descriptor.html)
- [`contextlib`](https://docs.python.org/3/library/contextlib.html) and [`functools`](https://docs.python.org/3/library/functools.html)
