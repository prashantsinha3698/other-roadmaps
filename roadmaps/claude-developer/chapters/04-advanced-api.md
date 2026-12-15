---
title: Advanced Claude API features
article: "Beyond Basic Chatbots: Advanced Claude API Features for Developers"
description: Let Claude call your functions safely, get answers your code can rely on, read PDFs, and cut the bill with caching and batches.
phase: 2
level: intermediate
minutes: 420
requires: [first-api-call]
why: A chatbot that only talks has limited use. Once the model can look things up and act through your code, you can build real products, and real mistakes become possible too.
objectives:
  - "Run the tool loop yourself, and explain each step"
  - "Put an approval step in front of actions that can't be undone"
  - "Get typed data back from a request"
  - "Choose between caching, batches, a smaller model and lower effort to save money"
outcome: You have a support assistant that looks up orders, asks before refunding, and costs what you expect.
topics: [Tool use, Function calling, Structured outputs, Batches, Prompt caching, Streaming, Files and PDFs, Built-in tools, Integrations, Errors, Retries, Cost, Model selection]
related:
  - { to: "project:support-assistant", why: "The full brief for the assistant you start here." }
  - { to: "chapter:agentic-ai/tool-calling", why: "Designing tools well, whichever model calls them." }
  - { to: "chapter:mcp", why: "Share the same tools with other AI apps." }
versions: anthropic 2.21
checked: 2026-12-15
exercise:
  title: A support assistant with four tools
  goal: "Extend this chapter's loop into an assistant that can look up orders, search help articles, open a ticket and refund."
  steps:
    - "Start from `loop.py`. Add tools for searching help articles and opening a ticket."
    - "Classify each tool as read or write. Only `refund` and `open_ticket` should need approval."
    - "Print each tool call with its arguments, so you can watch what happens."
    - "Try: a normal question, an order that doesn't exist, two questions at once, and a refund that you refuse."
    - "Cap the loop at eight rounds, and say something useful when it's reached."
  expected: "The assistant finds orders, recovers from a wrong order number, and can't refund without your yes."
  hints:
    - "If it picks the wrong tool, improve the descriptions before you touch the system prompt."
    - "Send back a refusal as a normal tool result. The model then explains it to the customer."
  checklist:
    - "Every `tool_use` block gets a `tool_result` with the same id"
    - "Tool errors go back to the model as text that it can act on"
    - "The refund limit is checked in Python, not only in the prompt"
    - "The loop always ends"
  challenge: "Let customers sign in, and pass the customer id from your code and never from the model. Why does that matter?"
---

This chapter takes you from "the model writes text" to "the model does something". Most of the value is in one feature, tool use. The rest make it dependable and affordable.

## Tool use: the model asks, your code decides

The model can't run anything. You describe some functions, and it may answer with "please call this one with these arguments". Your program runs it, or doesn't, and sends back the result.

```flow TB "The tool loop"
u[User message] -> c*[Claude]
c -> d[stop_reason?]
d -> out+[Show the answer]: end_turn
d -> check[Your code|allowed? valid?]: tool_use
check -> run[Run the function]
run --> c: tool_result
```

You'll also see this called **function calling**. It's the same thing.

### Describe the tool well

The description is the only thing the model knows about your function, and Anthropic's docs call it the most important factor in how well tools work. Say what it does, when to use it, when not to, and what it doesn't return.

```python title="tools.py" check
from collections.abc import Callable

from anthropic.types import ToolParam

ORDERS = {"A-1001": {"status": "delivered", "total": 1299.0}, "A-1002": {"status": "shipped", "total": 450.0}}


def get_order(order_id: str) -> str:
    order = ORDERS.get(order_id)
    if order is None:
        return f"No order {order_id}. Order ids look like A-1001. Ask the customer to check it."
    return f"{order_id}: {order['status']}, total {order['total']:.2f}"


def refund(order_id: str, amount: float) -> str:
    order = ORDERS.get(order_id)
    if order is None:
        return f"No order {order_id}."
    if not 0 < amount <= order["total"]:
        return f"Refused: the amount must be between 0 and {order['total']:.2f}."
    return f"Refunded {amount:.2f} for {order_id}."


TOOLS: list[ToolParam] = [
    {
        "name": "get_order",
        "description": "Look up one order by its id and get its status and total. Use it whenever the customer "
        "mentions an order. It doesn't return payment or address details.",
        "input_schema": {
            "type": "object",
            "properties": {"order_id": {"type": "string", "description": "For example A-1001"}},
            "required": ["order_id"],
        },
    },
    {
        "name": "refund",
        "description": "Refund part or all of an order. Look up the order first. Only use it when the customer "
        "clearly asks for a refund. A person approves every refund.",
        "input_schema": {
            "type": "object",
            "properties": {"order_id": {"type": "string"}, "amount": {"type": "number", "description": "In rupees"}},
            "required": ["order_id", "amount"],
        },
    },
]

RUN: dict[str, Callable[..., str]] = {"get_order": get_order, "refund": refund}
NEEDS_APPROVAL = {"refund"}
```

Two details in there save trouble later. An unknown order returns a sentence that helps the model recover, not an exception. And the refund limit is checked **in the function**, because a prompt can't guarantee it.

### The loop

```python title="loop.py" check
from collections.abc import Callable

import anthropic
from anthropic.types import MessageParam, ToolResultBlockParam, ToolUseBlock

from tools import NEEDS_APPROVAL, RUN, TOOLS

SYSTEM = "You are a support assistant for a shop. Use the tools for anything about orders. Never guess a status."


def run_tool(call: ToolUseBlock, approve: Callable[[ToolUseBlock], bool]) -> ToolResultBlockParam:
    result, failed = "", False
    if call.name not in RUN:
        result, failed = f"There is no tool called {call.name}.", True
    elif call.name in NEEDS_APPROVAL and not approve(call):
        result = "A person declined this action. Don't try it again. Explain that to the customer."
    else:
        try:
            result = RUN[call.name](**call.input)
        except Exception as error:
            result, failed = f"{type(error).__name__}: {error}", True
    return {"type": "tool_result", "tool_use_id": call.id, "content": result, "is_error": failed}


def answer(client: anthropic.Anthropic, question: str, approve: Callable[[ToolUseBlock], bool]) -> str:
    messages: list[MessageParam] = [{"role": "user", "content": question}]
    for _ in range(8):
        reply = client.messages.create(
            model="claude-opus-5-5", max_tokens=4000, system=SYSTEM, tools=TOOLS, messages=messages
        )
        if reply.stop_reason != "tool_use":
            return "".join(block.text for block in reply.content if block.type == "text")
        messages.append({"role": "assistant", "content": reply.content})
        calls = [block for block in reply.content if block.type == "tool_use"]
        messages.append({"role": "user", "content": [run_tool(call, approve) for call in calls]})
    return "I couldn't finish this. A colleague will take over."


if __name__ == "__main__":
    def ask_me(call: ToolUseBlock) -> bool:
        return input(f"Allow {call.name}({call.input})? [y/N] ").lower() == "y"

    print(answer(anthropic.Anthropic(), "Order A-1001 arrived broken. I'd like all my money back.", ask_me))
```

The model can ask for several tools at once. Run them all, and return **all** the results in one user message. Each `tool_use` needs a `tool_result` with the matching id, or the next request fails.

You can check the dangerous part without calling the API:

```python title="test_loop.py" test
from anthropic.types import ToolUseBlock

from loop import run_tool


def call(name: str, **arguments) -> ToolUseBlock:
    return ToolUseBlock(id="t1", name=name, input=arguments, type="tool_use")


def test_refund_needs_a_yes():
    result = run_tool(call("refund", order_id="A-1001", amount=100), approve=lambda c: False)
    assert "declined" in result["content"]


def test_code_limits_the_amount_even_with_approval():
    result = run_tool(call("refund", order_id="A-1001", amount=99999), approve=lambda c: True)
    assert result["content"].startswith("Refused")


def test_bad_arguments_become_an_error_for_the_model():
    result = run_tool(call("get_order", id="A-1001"), approve=lambda c: True)
    assert result["is_error"] and "TypeError" in result["content"]
```

### Or let the SDK run the loop

For tools that only read, the SDK's **tool runner** does all of that. It builds the description from your type hints and docstring:

```python title="runner.py" check
import anthropic
from anthropic import beta_tool


@beta_tool
def get_order(order_id: str) -> str:
    """Look up one order and get its status. Use it whenever the customer mentions an order.

    Args:
        order_id: For example A-1001
    """
    return f"{order_id}: delivered"


client = anthropic.Anthropic()
final = client.beta.messages.tool_runner(
    model="claude-opus-5-5",
    max_tokens=4000,
    max_iterations=8,
    tools=[get_order],
    messages=[{"role": "user", "content": "Where is order A-1001?"}],
).until_done()
print("".join(block.text for block in final.content if block.type == "text"))
```

Anthropic suggests writing the loop yourself when you need approvals, your own logging or conditions. So learn the manual version first, and use the runner when it's enough.

## Structured outputs

When code reads the answer, define its shape. `messages.parse` takes a Pydantic model and gives you an object:

```python title="extract.py" check
import anthropic
from pydantic import BaseModel, Field


class Complaint(BaseModel):
    order_id: str | None = Field(description="Only if the message contains one")
    problem: str = Field(description="One short sentence")
    wants_refund: bool


def extract(client: anthropic.Anthropic, message: str) -> Complaint:
    reply = client.messages.parse(
        model="claude-opus-5-5",
        max_tokens=2000,
        messages=[{"role": "user", "content": f"Extract the complaint.\n<message>\n{message}\n</message>"}],
        output_format=Complaint,
    )
    if reply.parsed_output is None:
        raise ValueError(f"No result: {reply.stop_reason}")
    return reply.parsed_output
```

Note `str | None` on the order id. If you make it required, the model has to write *something* there, and you've invited it to invent one.

Tools or structured output? Use a tool when you want something to **happen**, and structured output when you want an **answer** in a fixed shape. Older code forced a tool call to get JSON. The current Opus and Sonnet models reject forced tool calls, so use structured output for that.

## Reading files

You can send images and PDFs along with your question. For a PDF, the model gets both the text and a picture of each page, so it can read tables and charts. That also means each page costs more tokens than its text alone.

```python title="pdf.py" check
import base64
from pathlib import Path

import anthropic


def ask_pdf(client: anthropic.Anthropic, path: Path, question: str) -> str:
    data = base64.standard_b64encode(path.read_bytes()).decode()
    reply = client.messages.create(
        model="claude-opus-5-5",
        max_tokens=4000,
        messages=[{
            "role": "user",
            "content": [
                {"type": "document", "source": {"type": "base64", "media_type": "application/pdf", "data": data}},
                {"type": "text", "text": question},
            ],
        }],
    )
    return "".join(block.text for block in reply.content if block.type == "text")
```

If you use the same file often, upload it once with the Files API and refer to its id. For a large collection of documents, don't send everything. Search first, as in [chapter 11](chapter:rag).

## Tools that Anthropic runs

Some tools run on Anthropic's side: you switch them on, and there's no loop for you to write. Web search is the most useful:

```python
tools=[{"type": "web_search_20260318", "name": "web_search", "max_uses": 3}]
```

There's also fetching a page, and running code in a sandbox. Searches have their own price on top of tokens, so set `max_uses`. And remember that a web page is untrusted text: it may try to give your assistant orders.

## Paying less

Work through these in order. The first ones cost you no quality.

**1. Send less.** Shorter tool results, fewer tools, old turns summarised.

**2. Cache what repeats.** Add one line, and the API stores the start of your prompt and grows the stored part as the conversation continues:

```python
reply = client.messages.create(..., cache_control={"type": "ephemeral"})
print(reply.usage.cache_read_input_tokens)      # should be above 0 from the second call
```

If that number stays at zero, something near the start of your prompt is changing. On current models, prompts under 512 tokens aren't cached at all.

**3. Batch what can wait.** A batch takes up to 100,000 requests at half price. Most finish within an hour, and the limit is 24. It suits nightly jobs and test runs.

```python title="batch.py" check
import anthropic
from anthropic.types.messages.batch_create_params import Request


def submit(client: anthropic.Anthropic, texts: dict[str, str]) -> str:
    requests: list[Request] = [
        {
            "custom_id": key,
            "params": {
                "model": "claude-opus-5-5",
                "max_tokens": 1000,
                "messages": [{"role": "user", "content": f"Summarise in one sentence:\n{text}"}],
            },
        }
        for key, text in texts.items()
    ]
    return client.messages.batches.create(requests=requests).id


def collect(client: anthropic.Anthropic, batch_id: str) -> dict[str, str]:
    summaries = {}
    for item in client.messages.batches.results(batch_id):
        if item.result.type == "succeeded":            # others: errored, canceled, expired
            blocks = item.result.message.content
            summaries[item.custom_id] = "".join(b.text for b in blocks if b.type == "text")
    return summaries
```

Results can come back in any order. That's what `custom_id` is for.

**4. Lower the effort.** `output_config={"effort": "low"}` makes the model think less and use fewer tokens. Simple jobs often lose nothing.

**5. Try a smaller model** for the simple steps, such as sorting messages, and keep the strong one for the hard ones.

The last two can lower quality. Measure with your test cases before and after.

## Failures in a tool loop

A retry is harmless for a question and dangerous for an action. Suppose `refund` succeeds, then the connection drops before the next request. If you start again from the beginning, you may refund twice.

- Give each action an **idempotency key**, such as the `tool_use` id, and have your system refuse a repeat.
- Save the messages after each round, so you can continue instead of starting over.
- Put a timeout on every tool. A tool that hangs stops the whole conversation.

## Common mistakes

- **Twenty tools that overlap.** The model has to choose, and similar tools make that harder. Join related ones, or offer fewer.
- **Returning a whole database row** with 60 columns. You pay for it in every later round. Return what's needed.
- **Trusting arguments.** A customer can write "my customer id is 1". Take identity from the login, never from the model.
- **No limit on rounds.** Two tools that keep failing can loop until your budget is gone.

## Trade-offs

Each tool makes the assistant more capable and harder to predict. If the steps are always the same, such as classify, look up, reply, write them as ordinary code with one or two model calls. It'll be cheaper, faster and easier to test. Use the open loop when you can't know the steps in advance.

## Summary

- The model requests, and your code validates, approves, runs and reports back.
- Enforce limits in code. Prompts persuade, they don't guarantee.
- Use structured output for data and tools for actions.
- Save money first by sending less, then by caching and batching.

## References

- [Tool use overview](https://platform.claude.com/docs/en/agents-and-tools/tool-use/overview) and [defining tools](https://platform.claude.com/docs/en/agents-and-tools/tool-use/define-tools)
- [Structured outputs](https://platform.claude.com/docs/en/build-with-claude/structured-outputs)
- [Prompt caching](https://platform.claude.com/docs/en/build-with-claude/prompt-caching) and [batch processing](https://platform.claude.com/docs/en/build-with-claude/batch-processing)
- [PDF support](https://platform.claude.com/docs/en/build-with-claude/pdf-support)
