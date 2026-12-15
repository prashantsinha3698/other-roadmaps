---
title: Getting started with the Claude API
article: Building Your First Application with the Claude API
description: Sign in safely, send a first message in Python and TypeScript, keep a conversation going, stream the reply, and handle errors and cost.
phase: 2
level: beginner
minutes: 300
requires: [llms-and-claude, prompt-context-engineering]
why: Everything later in this roadmap is built on one endpoint. Learn its request and response properly, and tools, agents and RAG become variations on it.
objectives:
  - "Send a message and read every part of the response"
  - "Hold a conversation over an API that remembers nothing"
  - "Stream text as it's written"
  - "Handle rate limits, network trouble and cut-off answers"
outcome: You have a command-line chatbot that streams, remembers the conversation, shows its cost and survives a bad connection.
topics: [Claude Console, API keys, Authentication, Python SDK, TypeScript SDK, Messages API, Conversations, Streaming, Token usage, Errors, Rate limits, Environment variables, Cost]
related:
  - { to: "project:cli-chatbot", why: "The full project brief for this chapter's chatbot." }
  - { to: "chapter:python-developer/files-apis-automation", why: "HTTP, status codes and retries, if those are new to you." }
versions: anthropic 2.21 for Python and 1.21 for TypeScript, API version 2026-10-21
checked: 2026-12-15
exercise:
  title: A chatbot in your terminal
  goal: "Turn the code in this chapter into a chatbot that you'd be happy to use."
  steps:
    - "Get the basic loop running, with streaming."
    - "Show the cost of each reply, and the total when you leave."
    - "Add `/reset` to clear the history, and `/save` to write it to a Markdown file."
    - "Turn off your network and send a message. The program should explain, keep the history, and let you try again."
    - "Set `max_tokens` to 50 once, and make sure that the user is told that the answer was cut off."
  expected: "A conversation that remembers what you said, a running cost, and no tracebacks when things go wrong."
  hints:
    - "If a request fails, remove the last user message or keep it for a retry. Two user messages in a row usually mean you forgot."
    - "Keep the price per token in one place, with the date on which you checked it."
  checklist:
    - "No key in the code, and `.env` is in `.gitignore`"
    - "The whole `response.content` goes into the history, not only the text"
    - "A spending limit is set in the Console"
    - "It handles `max_tokens` and `refusal` as well as a normal end"
  challenge: "When the history gets long, summarise the older half with a separate request and continue from the summary. What does the bot forget?"
---

The Claude API has one endpoint that matters most: you send it a list of messages, and it sends the next one. This chapter covers what goes in, what comes out, and what to do when nothing comes out.

## Get access

1. Create an account in the [Claude Console](https://platform.claude.com/). It's separate from a Claude chat subscription.
2. Add credit. There was no free tier when this was checked, and the smallest purchase was $5. That goes a long way while learning.
3. Set a **spend limit** in the Console. A bug in a loop can make a thousand requests before you've finished your tea.

For work on your own machine, Anthropic now recommends signing in through the browser with its command-line tool, so there's no key to leak:

```bash
brew install anthropics/tap/ant    # macOS. Other systems: see the quickstart
ant auth login
```

For a server, or if you prefer it, create an **API key** in the Console and put it in an environment variable:

```bash
export ANTHROPIC_API_KEY="your key"
```

Both SDKs find either one by themselves.

> [!WARNING]
> Never put a key in your code, in Git, or in a web page or phone app. Anyone who finds it can spend your money. If one leaks, delete it in the Console first and clean up afterwards.

## The first message

```bash
uv add anthropic
```

```python title="first.py" check
import anthropic

client = anthropic.Anthropic()

response = client.messages.create(
    model="claude-opus-5-5",
    max_tokens=2000,
    system="You explain things to developers. Two or three sentences, no headings.",
    messages=[{"role": "user", "content": "What is a race condition?"}],
)

for block in response.content:
    if block.type == "text":
        print(block.text)

print(response.stop_reason, response.usage.input_tokens, response.usage.output_tokens)
```

The same in TypeScript:

```typescript title="first.ts" check
import Anthropic from "@anthropic-ai/sdk";

const client = new Anthropic();

const response = await client.messages.create({
  model: "claude-opus-5-5",
  max_tokens: 2000,
  system: "You explain things to developers. Two or three sentences, no headings.",
  messages: [{ role: "user", content: "What is a race condition?" }],
});

for (const block of response.content) {
  if (block.type === "text") console.log(block.text);
}
console.log(response.stop_reason, response.usage);
```

What you send:

- **`model`**: the exact model id.
- **`max_tokens`**: a hard limit on the output. It includes the model's thinking, so a tight value can use up the budget before there's any visible answer. It's a ceiling, not a target. You pay only for what's used.
- **`system`**: the standing instructions.
- **`messages`**: the conversation, alternating between `user` and `assistant`.

### The answer is a list of blocks

`response.content` isn't a string. It's a list, and a block can be `text`, `thinking`, `tool_use` or something else. Older tutorials write `response.content[0].text`, which breaks as soon as the first block is a thinking block. Loop, and check the type.

Then read **`stop_reason`**, which says why it stopped:

| Value | Meaning | What to do |
|---|---|---|
| `end_turn` | Finished normally | Use it |
| `max_tokens` | Hit your limit | Tell the user it's incomplete, or ask again with more room |
| `tool_use` | Wants you to run a tool | [Chapter 4](chapter:advanced-api) |
| `refusal` | Declined for safety reasons | Show a polite message. Don't retry the same request in a loop |
| `model_context_window_exceeded` | The window is full | Shorten the history |

## A conversation

The API remembers nothing, so you send the history each time. Keep a list, add to it, and send the whole thing:

```flow TB "Each turn sends the whole conversation again"
you[You type] -> hist*[History list]: add user message
hist -> api[Claude API]: all messages
api -> show+[Show the reply]
api --> hist: add the reply's content
```

```python title="chat.py" check
import anthropic
from anthropic.types import MessageParam

MODEL = "claude-opus-5-5"
PRICE_IN, PRICE_OUT = 4.00, 20.00       # dollars per million tokens, checked December 2026


class Chat:
    def __init__(self, client: anthropic.Anthropic, system: str) -> None:
        self.client = client
        self.system = system
        self.history: list[MessageParam] = []
        self.cost = 0.0

    def send(self, text: str) -> str:
        """Send one message, print the reply as it arrives, and return it."""
        messages: list[MessageParam] = [*self.history, {"role": "user", "content": text}]
        with self.client.messages.stream(
            model=MODEL, max_tokens=8000, system=self.system, messages=messages
        ) as stream:
            for piece in stream.text_stream:
                print(piece, end="", flush=True)
            reply = stream.get_final_message()
        print()

        # Only now, so that a failed request leaves the history as it was.
        self.history = [*messages, {"role": "assistant", "content": reply.content}]
        self.cost += (reply.usage.input_tokens * PRICE_IN + reply.usage.output_tokens * PRICE_OUT) / 1e6
        if reply.stop_reason == "max_tokens":
            print("[cut off: the answer reached the length limit]")
        elif reply.stop_reason == "refusal":
            print("[Claude declined to answer that]")
        return "".join(block.text for block in reply.content if block.type == "text")


def main() -> None:
    chat = Chat(anthropic.Anthropic(), "You help a developer in a terminal. Be brief.")
    while (text := input("\nyou › ").strip()) not in ("", "/quit"):
        try:
            chat.send(text)
        except anthropic.AuthenticationError:
            raise SystemExit("Not signed in. Run `ant auth login`, or check your API key.")
        except anthropic.RateLimitError:
            print("Too many requests, or the spending cap is reached. Wait a little and try again.")
        except anthropic.APIConnectionError:
            print("Can't reach the API. Check your connection, then send that again.")
        except anthropic.APIStatusError as error:
            print(f"The API returned {error.status_code}. Request id: {error.request_id}")
    print(f"Total: ${chat.cost:.4f}")


if __name__ == "__main__":
    main()
```

Two lines deserve attention.

`"content": reply.content` puts the **whole** reply into the history, not just its text. The other blocks matter: the API expects thinking and tool blocks to come back unchanged.

And the history changes only after a request has succeeded. If the connection drops, you can send the same message again without a half-finished turn in the way.

## Streaming

A long answer can take many seconds. Streaming shows the first words almost at once, which feels completely different to the person waiting. The total time doesn't change.

It's practical as well as pleasant. A long answer without streaming can hit a network timeout, and the Python SDK refuses to start a non-streaming request that it expects to take longer than about ten minutes. As a rule, stream whenever a person is waiting or `max_tokens` is high.

With streaming, an error can arrive **after** the first words have been shown. The SDK doesn't retry that one, so be ready to mark an answer as incomplete.

## When things go wrong

| Error | Meaning | Retry? |
|---|---|---|
| 400 | Something is wrong with your request | No. Read the message |
| 401, 403 | Not signed in, or not allowed | No |
| 402 | A billing problem | No |
| 429 | Too many requests, or a spending cap | Yes, after the wait it names. A reached cap won't clear by itself |
| 500, 529 | A fault or overload at Anthropic | Yes, with growing waits |

The SDK already retries connection errors, 429s and server errors twice, with growing waits. You can change that with `Anthropic(max_retries=4)`. Don't wrap it in another retry loop unless you've worked out how many attempts that makes in total.

**Rate limits** count requests and tokens per minute, for your whole organisation. The Console shows yours. If you plan to send thousands of requests at once, look at [batches](chapter:advanced-api) instead.

When you contact support, include the **request id**. It's on every error as `error.request_id`.

## What does it cost?

`response.usage` gives exact numbers for every call, so you never have to estimate afterwards. Watch one effect in particular. Because the whole history is sent each time, the input grows with every turn:

```python title="growth.py" run
PRICE_IN, PRICE_OUT = 4.00, 20.00
question, answer = 100, 400            # tokens per turn

history = total = 0.0
for turn in range(1, 31):
    sent = history + question
    total += (sent * PRICE_IN + answer * PRICE_OUT) / 1e6
    history = sent + answer
    if turn in (1, 10, 30):
        print(f"turn {turn:>2}: {sent:>6.0f} tokens sent, ${total:.3f} so far")
```
```text
turn  1:    100 tokens sent, $0.008 so far
turn 10:   4600 tokens sent, $0.174 so far
turn 30:  14600 tokens sent, $1.122 so far
```

Thirty short turns cost well over a hundred times as much as the first one. Three things help: cache the repeated part, summarise old turns, or start a new conversation when the topic changes. [Chapter 4](chapter:advanced-api) shows caching.

## Test it without paying

You can test your own logic with no network and no key. The SDK accepts a custom HTTP client, so give it one that returns a fixed reply:

```python title="test_first.py" test
import anthropic
import httpx2
import pytest


def fake_client(status: int, body: dict) -> anthropic.Anthropic:
    transport = httpx2.MockTransport(lambda request: httpx2.Response(status, json=body))
    return anthropic.Anthropic(api_key="test", max_retries=0, http_client=anthropic.DefaultHttpxClient(transport=transport))


def ask(client: anthropic.Anthropic, question: str) -> str:
    reply = client.messages.create(
        model="claude-opus-5-5", max_tokens=2000, messages=[{"role": "user", "content": question}]
    )
    return "".join(block.text for block in reply.content if block.type == "text")


def test_skips_blocks_that_are_not_text():
    client = fake_client(200, {
        "id": "msg_1", "type": "message", "role": "assistant", "model": "claude-opus-5-5",
        "content": [{"type": "thinking", "thinking": "", "signature": "x"}, {"type": "text", "text": "Hello"}],
        "stop_reason": "end_turn", "stop_sequence": None, "usage": {"input_tokens": 5, "output_tokens": 2},
    })
    assert ask(client, "Hi") == "Hello"


def test_rate_limit_is_a_clear_error():
    client = fake_client(429, {"type": "error", "error": {"type": "rate_limit_error", "message": "Slow down"}})
    with pytest.raises(anthropic.RateLimitError):
        ask(client, "Hi")
```

This proves that your code handles a reply correctly. It says nothing about whether the model's replies are any good. That's a separate kind of test, in [chapter 12](chapter:evaluation-security).

## Common mistakes

- **Calling the API from the browser.** Your key would be visible to every visitor. Call your own backend, and let that call Claude.
- **A very low `max_tokens`.** You get half an answer, or none, and blame the model.
- **Copying old code.** If a sample sets `temperature` or `budget_tokens`, it was written for older versions. Check the current docs.
- **Ignoring `stop_reason`.** A cut-off list of 8 items looks just like a complete list of 8 items.

## Limits to keep in mind

The API doesn't know today's date, your files or the current news unless you provide them. It can be slow at busy times. Models are also retired eventually: Anthropic publishes the dates, so keep the model id in your settings and look at the deprecations page a few times a year.

## Summary

- One endpoint: a list of messages in, a list of blocks out.
- You keep the history and send all of it.
- Check `stop_reason` and `usage` on every reply.
- Stream for people, and let the SDK handle the ordinary retries.

## References

- [Get started with Claude](https://platform.claude.com/docs/en/get-started)
- [Streaming](https://platform.claude.com/docs/en/build-with-claude/streaming) and [stop reasons](https://platform.claude.com/docs/en/build-with-claude/handling-stop-reasons)
- [Errors](https://platform.claude.com/docs/en/api/errors) and [rate limits](https://platform.claude.com/docs/en/api/rate-limits)
- SDKs for [Python](https://platform.claude.com/docs/en/api/sdks/python) and [TypeScript](https://platform.claude.com/docs/en/api/sdks/typescript)
