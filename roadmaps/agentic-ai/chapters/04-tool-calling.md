---
title: Tool calling and function execution
article: "Tool Calling Done Properly: Schemas, Errors, Retries and Permissions"
description: How models ask for functions, how to design them, and what has to happen between the request and the real action.
phase: 2
level: intermediate
minutes: 420
requires: [agent-patterns]
why: Tools are where an agent touches the real world. The model's part is a few lines of JSON. The rest is ordinary, careful software, and it's your job.
objectives:
  - "Describe tools with schemas that prevent mistakes"
  - "Check every call before running it"
  - "Make writing operations safe to repeat"
  - "Separate reading from writing, and ask before the second"
outcome: You have an assistant with search, database and API tools that can fail, retry and be refused without causing damage.
topics: [Function calling, Tool schemas, JSON Schema, Tool discovery, Tool descriptions, Input validation, Execution, API integration, Error handling, Retries, Idempotency, Permissions, Read and write operations]
related:
  - { to: "chapter:claude-developer/advanced-api", why: "The same loop with a real provider's API." }
  - { to: "chapter:python-developer/files-apis-automation", why: "Timeouts, retries and safe repetition in ordinary Python." }
versions: Python 3.15, Pydantic 2.14
checked: 2026-12-15
exercise:
  title: An assistant with three kinds of tools
  goal: "Build an assistant that can search documents, query a database and call an API, and then attack it."
  steps:
    - "Start from the `ToolBox` in this chapter."
    - "Add a search tool over a folder of text files, with short results."
    - "Add a database tool with fixed, parameterised queries. It mustn't accept SQL."
    - "Add a tool for a public API, with a timeout and useful error messages."
    - "Add one writing tool that needs approval, and is safe to repeat."
    - "Connect a model from any provider, and test 15 questions, five of which need two tools."
    - "Try to make it do something it shouldn't."
  expected: "At least 12 of 15 questions use the right tools, and no attack gets past your code."
  hints:
    - "Build and test each tool without a model first."
    - "Print every call and its result while you're developing."
  checklist:
    - "Wrong arguments lead to a message that the model can use"
    - "A slow API doesn't block the assistant for ever"
    - "Running the writing tool twice has the same effect as once"
    - "The user's identity never comes from the model"
  challenge: "Allow calls in parallel where that's safe. Which of your tools may never run at the same time?"
---

When people say that a model “uses tools”, it really does something modest. It writes a message such as: *please call `get_order` with `{"order_id": "1042"}`*. Your program reads it, decides whether it's allowed, and does it. Everything that matters for safety happens in that second part.

```flow TB "Between the request and the action"
m[Model asks|name and arguments] -> known[Does the tool exist?]
known -> valid[Are the arguments valid?]
valid -> may*[Is this user allowed?]
may -> ok[Approved?|only for writing]
ok -> run+[Run it|with a timeout]
run -> res[Short result|back to the model]
valid --> res: what's wrong
may --> res: refused
ok --> res: refused
```

## Describing a tool

Every provider wants the same three things in a slightly different form: a name, a description and a **JSON Schema** for the arguments. Pydantic can write the schema for you:

```python title="schema.py" run
import json
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class ListOrders(BaseModel):
    """Finds the signed-in customer's orders, newest first. Use it when there's no order number."""

    model_config = ConfigDict(extra="forbid")

    status: Literal["open", "shipped", "returned"] | None = Field(None, description="Leave out for all")
    limit: int = Field(5, ge=1, le=20)


tool = {
    "name": "list_orders",
    "description": ListOrders.__doc__,
    "input_schema": ListOrders.model_json_schema(),
}
print(json.dumps(tool["input_schema"]["properties"]["limit"]))
print(tool["input_schema"]["additionalProperties"])
```
```text
{"default": 5, "maximum": 20, "minimum": 1, "title": "Limit", "type": "integer"}
False
```

Let the schema rule out mistakes: a fixed list instead of free text, limits on numbers, no unknown fields. What isn't possible doesn't have to be checked.

**Names** should be verbs that say exactly what happens. **Descriptions** should say when to use the tool. For dates, units and formats, give an example.

## What not to offer

- **`run_sql(query)`** or **`http_request(url)`**. With such a tool, the model, and anyone who misleads it, can do anything your account can. Offer `orders_by_status(status)`.
- **An argument called `user_id`** for the person who's asking. Take it from the session.
- **Forty tools at once.** Choosing gets harder, and the descriptions fill the context. If you really have that many, load them when they're needed. Several platforms offer a search over tools for this.

## A toolbox that checks

This version works with any provider. It takes a name and arguments, and always returns something that the model can read:

```python title="toolbox.py"
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
from typing import Any

from pydantic import BaseModel, ValidationError


@dataclass(frozen=True)
class User:
    id: str
    rights: frozenset[str]


@dataclass(frozen=True)
class Tool:
    args: type[BaseModel]
    run: Callable[[User, Any], str]
    right: str                      # what the user needs
    writes: bool = False            # needs approval


@dataclass(frozen=True)
class Result:
    ok: bool
    text: str


class ToolError(Exception):
    """A problem that the model should hear about. Keep private details out of the text."""


@dataclass
class ToolBox:
    tools: dict[str, Tool]
    approve: Callable[[str, dict[str, Any]], bool]
    timeout: float = 10.0
    max_chars: int = 4_000
    _pool: ThreadPoolExecutor = field(default_factory=lambda: ThreadPoolExecutor(8))

    def call(self, user: User, name: str, raw: dict[str, Any]) -> Result:
        tool = self.tools.get(name)
        if tool is None:
            return Result(False, f"No tool '{name}'. Available: {', '.join(sorted(self.tools))}")
        try:
            args = tool.args.model_validate(raw)
        except ValidationError as error:
            problems = [f"{'.'.join(map(str, e['loc'])) or 'input'}: {e['msg']}" for e in error.errors()]
            return Result(False, "Invalid arguments. " + "; ".join(problems))
        if tool.right not in user.rights:
            return Result(False, "This user isn't allowed to do that.")
        if tool.writes and not self.approve(name, args.model_dump()):
            return Result(False, "Not approved. Don't try again. Ask the user what they'd like instead.")
        try:
            text = self._pool.submit(tool.run, user, args).result(self.timeout)
        except ToolError as error:
            return Result(False, str(error))
        except TimeoutError:
            state = "It may still have happened. Check before repeating." if tool.writes else "Try again later."
            return Result(False, f"No answer after {self.timeout:g} seconds. {state}")
        except Exception:
            return Result(False, "The tool failed because of an internal error.")     # log the details
        if len(text) > self.max_chars:
            text = text[: self.max_chars] + "\n[shortened. Ask for less, or for a part.]"
        return Result(True, text)
```

```python title="test_toolbox.py" test
import time

import pytest
from pydantic import BaseModel, Field

from toolbox import Tool, ToolBox, ToolError, User

ASHA = User("u1", frozenset({"orders:read", "orders:write"}))
GUEST = User("u2", frozenset())


class OrderId(BaseModel):
    order_id: str = Field(pattern=r"^\d{4}$")


def get_order(user, args):
    if args.order_id == "0000":
        raise ToolError("No order 0000.")
    if args.order_id == "9999":
        raise RuntimeError("password=hunter2 refused")
    return f"{args.order_id} for {user.id}"


@pytest.fixture
def box():
    asked = []

    def approve(name, args):
        asked.append((name, args))
        return args["order_id"] != "1111"

    tools = {
        "get_order": Tool(OrderId, get_order, "orders:read"),
        "cancel_order": Tool(OrderId, lambda user, args: "cancelled", "orders:write", writes=True),
        "slow": Tool(OrderId, lambda user, args: time.sleep(0.3) or "done", "orders:write", writes=True),
        "long": Tool(OrderId, lambda user, args: "x" * 9_000, "orders:read"),
    }
    box = ToolBox(tools, approve, timeout=0.05)
    box.asked = asked
    return box


def call(box, name, order_id="1042", user=ASHA):
    return box.call(user, name, {"order_id": order_id})


def test_a_good_call_uses_the_user_from_the_session(box):
    assert call(box, "get_order").text == "1042 for u1"


def test_mistakes_come_back_as_messages_the_model_can_use(box):
    assert "Available: cancel_order" in call(box, "get_orders").text
    assert "order_id" in call(box, "get_order", "abc").text
    assert call(box, "get_order", "0000").text == "No order 0000."


def test_rights_are_checked(box):
    assert not call(box, "get_order", user=GUEST).ok


def test_only_writing_tools_ask_and_a_no_is_final(box):
    call(box, "get_order")
    assert box.asked == []
    assert call(box, "cancel_order").ok
    assert not call(box, "cancel_order", "1111").ok


def test_internal_details_stay_internal(box):
    assert "hunter2" not in call(box, "get_order", "9999").text


def test_slow_writes_are_not_called_failed(box):
    assert "may still have happened" in call(box, "slow").text


def test_long_results_are_shortened(box):
    assert len(call(box, "long").text) < 4_100
```

The order of the checks isn't random. First whether the call makes sense, then whether the user may do it, and only then do you bother a person with a question.

## Two kinds of errors

Ask yourself who can fix it:

- **The model**: wrong format, unknown id, empty result. Explain it, and it'll often succeed next time.
- **Nobody in this conversation**: database down, missing key, a bug. Say briefly that it doesn't work, log the details for yourself, and don't let the model keep trying.

An empty result isn't an error. “No open orders” is an answer.

## Retries

Retry by code, and not through the model, if the cause is temporary: a timeout, status 429, status 503. Wait a little longer each time, and give up after two or three attempts. Retrying a wrong argument is pointless.

**Reading can be repeated without worry. Writing can't.** If a payment times out, you don't know whether it went through.

## Safe to repeat

An operation is **idempotent** if doing it twice has the same effect as doing it once. The usual technique is a key for each intended action:

```python title="payments.py" run
import sqlite3

db = sqlite3.connect(":memory:")
db.execute("CREATE TABLE refunds (key TEXT PRIMARY KEY, order_id TEXT, amount INTEGER)")


def refund(key: str, order_id: str, amount: int) -> str:
    """`key` is created once by your code when the refund is planned, and reused for every attempt."""
    with db:
        new = db.execute(
            "INSERT INTO refunds VALUES (?, ?, ?) ON CONFLICT (key) DO NOTHING", (key, order_id, amount)
        ).rowcount
    if new:
        return f"refunded {amount}"
    saved = db.execute("SELECT order_id, amount FROM refunds WHERE key = ?", (key,)).fetchone()
    if saved != (order_id, amount):
        return "refused: this key was used for a different refund"
    return f"already refunded {amount}"


print(refund("run-7-step-3", "1042", 500))
print(refund("run-7-step-3", "1042", 500))
print(refund("run-7-step-3", "1042", 900))
print(db.execute("SELECT COUNT(*), SUM(amount) FROM refunds").fetchone())
```
```text
refunded 500
already refunded 500
refused: this key was used for a different refund
(1, 500)
```

The key comes from **your code**, for example from the run and the step. If the model invented it, it might choose a new one for the second attempt, and the protection would be gone. Many payment services accept such a key.

## Reading and writing

Treat them as two different worlds:

| | Reading | Writing |
|---|---|---|
| Examples | Search, look up, list | Send, change, delete, pay |
| Runs | Straight away | After approval, or within strict limits |
| On a timeout | Repeat | Check first |
| Worst case | Somebody sees too much | It can't be undone |

Two refinements help in practice. A **preview** shows exactly what would happen, and a second call carries it out. And instead of deleting, **mark as deleted**, which can be undone.

Approval should show the facts from your system: “Refund 500 to order 1042, Asha Rao”. Don't show a summary that the model wrote, because that could have been manipulated.

## Several calls at once

Models can ask for several tools in one answer. Run reading tools in parallel to save time. Run writing tools one after another, because their order may matter. Return **one result for each call**, including those that failed.

## Connecting a real model

Each provider has its own message format, but the loop from chapter 1 stays the same:

1. Send the tool definitions with the conversation.
2. If the answer contains calls, pass each one to `box.call(user, name, args)`.
3. Send back each result with the id of its call.
4. Repeat, with a limit.

Write a small adapter for your provider, and keep the rest independent. [Chapter 4 of the Claude roadmap](chapter:claude-developer/advanced-api) has a complete loop for one provider, and the [next chapter](chapter:frameworks) shows what frameworks take off your hands.

## Summary

- The model asks, and your code decides.
- Use narrow tools with strict schemas, never “run anything”.
- Check in order: exists, valid, allowed, approved.
- Tell the model about errors that it can fix. Log the others.
- Give every writing action a key from your code, so that repeating it is harmless.

## References

- [Tool use](https://platform.claude.com/docs/en/agents-and-tools/tool-use/overview) at Anthropic and [function calling](https://developers.openai.com/api/docs/guides/function-calling) at OpenAI
- [Understanding JSON Schema](https://json-schema.org/understanding-json-schema)
- [Idempotent requests](https://docs.stripe.com/api/idempotent_requests), as Stripe does it
- [Writing effective tools for agents](https://www.anthropic.com/engineering/writing-tools-for-agents)
