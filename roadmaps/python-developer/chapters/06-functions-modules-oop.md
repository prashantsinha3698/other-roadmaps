---
title: Functions, modules and object-oriented programming
article: Organising Python code so it stays readable
description: Arguments, scope, comprehensions, modules, classes, dataclasses and type hints, and how to decide between a plain function and a class.
phase: 1
level: intermediate
minutes: 300
requires: [fundamentals, data-structures]
why: A single file works until about 200 lines. These are the tools for splitting a program so that you can still find things, and everything from FastAPI to agent SDKs is built on them.
objectives:
  - "Write functions with clear arguments, and avoid the mutable default trap"
  - "Split a program into modules without circular imports"
  - "Decide when a class earns its place"
  - "Use dataclasses and type hints to make data self-describing"
outcome: You can take a messy 200-line script and split it into pieces that each have one job.
topics: [Functions, Arguments, Scope, Lambda, Comprehensions, Modules, Packages, Classes, Inheritance, Encapsulation, Polymorphism, Dataclasses, Type hints, Exceptions]
related:
  - { to: "chapter:testing-quality", why: "Small functions with no hidden state are the ones you can test." }
checked: 2026-12-15
exercise:
  title: Split up a messy script
  goal: "Turn one long function into small pieces, and model its data with dataclasses."
  steps:
    - "Write (or find) a single function that reads a list of order dictionaries, skips invalid ones, applies a discount, and prints a summary. About 40 lines is enough."
    - "Create an `Order` dataclass with type hints, and a custom `InvalidOrder` exception."
    - "Move the parsing, the discount rule and the summary into three functions. Only one of them may print."
    - "Put the dataclass in `models.py`, the rules in `pricing.py`, and the printing in `main.py`."
  expected: "The output is the same as before. `pricing.py` can be imported and used without printing anything."
  hints:
    - "If two modules need to import each other, the thing they share belongs in a third."
    - "`@dataclass(frozen=True)` stops anyone changing an order after it's made."
  checklist:
    - "No function does two of: read, decide, print"
    - "Every function has type hints"
    - "Invalid data raises `InvalidOrder`, and it's caught in exactly one place"
    - "There's no class with only `__init__` and one method"
  challenge: "Add a second discount rule without editing the first. Pass the rule in as a function."
---

There's a moment in every growing script when you scroll up to check what a variable was, scroll back down, and forget why. This chapter is about the tools that prevent it. The order matters: reach for functions first, then modules, and classes only when data and behaviour really belong together.

## Arguments that explain themselves

```python title="arguments.py" run
def send(to: str, body: str, *, urgent: bool = False, tags: list[str] | None = None) -> str:
    tags = tags or []
    prefix = "[URGENT] " if urgent else ""
    return f"{prefix}{body} -> {to} {tags}"


print(send("asha@example.com", "Server down", urgent=True, tags=["ops"]))
print(send("ravi@example.com", "Lunch?"))
```
```text
[URGENT] Server down -> asha@example.com ['ops']
Lunch? -> ravi@example.com []
```

The lone `*` means everything after it must be passed by name. Compare `send(a, b, True)` with `send(a, b, urgent=True)`. Six months later, only one of those makes sense.

Why `tags=None` rather than `tags=[]`? Because Python creates a default value **once**, when the function is defined:

```python run
def add_tag(tag, tags=[]):      # don't do this
    tags.append(tag)
    return tags


print(add_tag("a"))
print(add_tag("b"))
```
```text
['a']
['a', 'b']
```

The second call still sees the first one's list. It's one of Python's best-known traps, and the fix is always the same: default to `None`, and create the list inside.

You'll also meet `*args` (any number of positional arguments, as a tuple) and `**kwargs` (any named ones, as a dictionary). They're useful when you're wrapping another function. In everyday code, they hide what a function accepts.

## Scope

A name assigned inside a function exists only there. Functions can read names from outside, but assigning makes a new local one. You can override that with `global`, and you almost never should: once anything can change a value, nothing tells you who did. Pass values in, and return values out.

## Comprehensions and lambdas

A comprehension builds a list, set or dictionary from a loop:

```python run
prices = {"pen": 20, "bag": 900, "book": 250}

cheap = [name for name, price in prices.items() if price < 500]
with_tax = {name: round(price * 1.18, 2) for name, price in prices.items()}
total = sum(price for price in prices.values())

print(cheap, with_tax["bag"], total)
print(max(prices, key=lambda name: prices[name]))
```
```text
['pen', 'book'] 1062.0 1170
bag
```

The version inside `sum(...)` has no brackets. That's a **generator expression**: it produces values one at a time instead of building a list first, which matters when there are millions.

A `lambda` is a function with no name and one expression. It suits a short `key=`. If it needs a comment, give it a name with `def`. The same test works for comprehensions: once there are two loops and a condition, write the loop.

## Modules and packages

A module is a `.py` file. A package is a folder of them. Split by what changes together:

```text
shop/
├── __init__.py
├── models.py      # what an order is
├── pricing.py     # rules, no input or output
├── storage.py     # reading and writing
└── cli.py         # talks to the person
```

```flow LR "Imports point one way: from the edges towards the centre"
cli[cli.py] -> pricing*[pricing.py]
cli -> storage[storage.py]
storage -> models+[models.py]
pricing -> models
```

If you see `ImportError: cannot import name ... (most likely due to a circular import)`, two modules need each other. Move what they share into a third. That's nearly always `models.py`.

## Dataclasses: data with names

Passing dictionaries around works until someone types `order["quantitiy"]`. A dataclass gives the data a shape, and your editor can check it.

```python title="models.py" run
from dataclasses import dataclass


class InvalidOrder(ValueError):
    """The order can't be processed as given."""


@dataclass(frozen=True)
class Order:
    item: str
    quantity: int
    unit_price: float

    def __post_init__(self) -> None:
        if self.quantity < 1:
            raise InvalidOrder(f"quantity must be at least 1, got {self.quantity}")

    @property
    def total(self) -> float:
        return self.quantity * self.unit_price


order = Order("pen", 3, 20.0)
print(order)
print(order.total)
try:
    Order("pen", 0, 20.0)
except InvalidOrder as error:
    print("Rejected:", error)
```
```text
Order(item='pen', quantity=3, unit_price=20.0)
60.0
Rejected: quantity must be at least 1, got 0
```

`@dataclass` writes the `__init__`, the readable printout and the equality check for you. `frozen=True` makes it read-only. And because the check runs when the object is created, an `Order` that exists is a valid one. No other code has to wonder.

`InvalidOrder` is a custom exception. It takes two lines, and it lets a caller catch *your* problem without also catching every other `ValueError`.

## Classes, when they earn their place

A class makes sense when several functions keep needing the same data, and that data changes over time.

```python title="notify.py" run
from typing import Protocol


class Notifier(Protocol):
    def send(self, message: str) -> str: ...


class EmailNotifier:
    def __init__(self, address: str) -> None:
        self._address = address          # leading underscore: internal, please leave alone

    def send(self, message: str) -> str:
        return f"email to {self._address}: {message}"


class SmsNotifier:
    def __init__(self, number: str) -> None:
        self._number = number

    def send(self, message: str) -> str:
        return f"sms to {self._number}: {message[:20]}"


def alert(channels: list[Notifier], message: str) -> list[str]:
    return [channel.send(message) for channel in channels]


for line in alert([EmailNotifier("ops@example.com"), SmsNotifier("99999")], "Disk is 90% full on web-1"):
    print(line)
```
```text
email to ops@example.com: Disk is 90% full on web-1
sms to 99999: Disk is 90% full on 
```

Three of the classic object-oriented ideas are in there:

- **Encapsulation**: callers use `send`. The address is the object's own business. Python marks that with a leading underscore and trusts you.
- **Polymorphism**: `alert` doesn't care which kind it gets, as long as it can `send`.
- **Composition**: `alert` is handed its channels, so a test can hand it a fake one.

`Protocol` describes what an object must be able to do, without the classes having to inherit from anything.

The fourth idea is **inheritance**: `class Savings(Account)` starts with everything `Account` has. Use it when one thing truly *is* a kind of another, and keep it to one level. Deep family trees mean reading five files to learn what one method does.

> [!TIP]
> If a class has an `__init__` and one other method, it's probably a function. If all it has is data, it's a dataclass.

## Type hints

You've seen them on every function here. The ones you'll use most:

| Hint | Means |
|---|---|
| `list[str]`, `dict[str, int]` | A container and what's in it |
| `str \| None` | Might be missing. Check before using it |
| `Literal["low", "high"]` | One of these exact values |
| `Callable[[Order], float]` | A function taking an `Order` and returning a float |

Python ignores them at run time. A checker such as mypy or pyright reads them and finds mistakes before you run anything. Libraries such as FastAPI and Pydantic go further and use them to validate data.

## Where this goes wrong

- **Classes by habit.** People coming from Java or Apex often wrap everything in a class. In Python, a module full of functions is perfectly normal.
- **A `utils.py` that swallows everything.** Name modules after what they're about.
- **Catching an exception just to print it.** Let it travel up to the place that can do something about it.
- **Hints that lie.** `-> Order` on a function that sometimes returns `None` is worse than no hint.

Structure has a cost too. Five files for a 60-line script makes it harder to follow, not easier. Split when you feel the pain, not before.

## Summary

- Pass values in, return values out, and make options keyword-only.
- Never use a list or dictionary as a default argument.
- Dataclasses for data, functions for rules, classes for data that changes and has behaviour.
- Imports should point in one direction.

## References

- [Defining functions](https://docs.python.org/3/tutorial/controlflow.html#defining-functions)
- [Modules](https://docs.python.org/3/tutorial/modules.html)
- [`dataclasses`](https://docs.python.org/3/library/dataclasses.html)
- [`typing`: support for type hints](https://docs.python.org/3/library/typing.html)
