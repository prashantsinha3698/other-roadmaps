---
title: Deployment and production engineering
article: "From Demo to Production: Running a Claude Application"
description: Architecture, streaming APIs, Docker, CI, limits, cost control and model changes, for an AI application that other people depend on.
phase: 4
level: advanced
minutes: 480
requires: [python-apps, evaluation-security]
why: A demo has one user who wants it to work. Production has many users, slow days, surprising bills and a model that will be replaced. This chapter prepares you for those.
objectives:
  - "Choose an architecture that fits slow, expensive calls"
  - "Build an API that streams, limits use and fails politely"
  - "Package and release it with tests and evals in CI"
  - "Control the cost, and change models without surprises"
outcome: You have a deployed application with limits, monitoring, a fallback, and a written plan for the next model change.
topics: [Production architecture, Backend design, API security, Configuration, Docker, CI/CD, Deployment, Logging, Monitoring, Reliability, Scaling, Cost management, Troubleshooting, Version management]
related:
  - { to: "project:developer-assistant", why: "The final project. It uses every part of this roadmap." }
  - { to: "chapter:python-developer/packaging-deployment", why: "Docker and CI for Python, step by step." }
  - { to: "chapter:agentic-ai/deploying-agents", why: "What changes when the application is an agent that runs for minutes." }
versions: Python 3.15, FastAPI 0.168.1, anthropic 2.21.0
checked: 2026-12-15
exercise:
  title: Put it online, then break it
  goal: "Deploy one of your applications, and show that it behaves well when things go wrong."
  steps:
    - "Add a daily limit for each user, a timeout and a fallback message."
    - "Build a container that doesn't run as root and has no key inside."
    - "Let CI run lint, types and tests for each pull request, and the evaluation before a release."
    - "Deploy it to a host of your choice, with a spending limit in the Claude Console."
    - "Break it: wrong API key, provider unreachable, 50 requests at once, a user over the limit."
    - "Write a one-page runbook with what you saw, and what to do about it."
  expected: "A public or private address that works, and a runbook where each failure has a symptom, a cause and a first step."
  hints:
    - "Point the SDK at an address that doesn't exist to see a provider failure."
    - "Use a test key with a small limit for all of this."
  checklist:
    - "The key isn't in the image, the repository or the browser"
    - "Each failure gives the user a clear message"
    - "I can see yesterday's cost for each feature"
    - "I can go back to the last version in a few minutes"
  challenge: "Run the new version for 10% of requests for a day, compare the numbers, then decide."
---

Calls to a model are different from most things your backend does. They take seconds or minutes, they cost money each time, and the answer varies. Those three facts shape everything in this chapter.

## An architecture that fits

```flow TB "A modest setup that carries you a long way"
browser[Browser] -> api*[Your API|sign-in, limits, streaming]
api -> claude[Claude API]
api -> db[Database|users, history, usage]
api -> queue[Queue]: long jobs
queue -> worker[Worker]
worker -> claude
worker -> db
api -> obs[Logs, traces, costs]
worker -> obs
```

- **The browser never calls the model directly.** It would need your key, and anyone could take it.
- **Short answers** are streamed by the API.
- **Long jobs**, such as an agent or a big document, go into a queue. The user gets a job id straight away, and the result later. Don't hold a web request open for ten minutes.
- **The database keeps the state.** Then any copy of your API can answer any request, and you can run several.

Start with one service and one database. Add the queue when you have long jobs, and not before.

## An endpoint that behaves well

```python title="api.py"
import logging
from collections.abc import AsyncIterator
from typing import Annotated, Protocol

from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

log = logging.getLogger("assistant")
DAILY_TOKENS = 50_000
FALLBACK = "The assistant isn't available right now. Please try again in a few minutes."


class Question(BaseModel):
    text: str = Field(min_length=1, max_length=4_000)


class Model(Protocol):
    def stream(self, text: str) -> AsyncIterator[str]: ...


class Usage:
    """Tokens used today, for each user. Use your database or Redis in production."""

    def __init__(self) -> None:
        self.tokens: dict[str, int] = {}

    def left(self, user: str) -> int:
        return DAILY_TOKENS - self.tokens.get(user, 0)

    def add(self, user: str, tokens: int) -> None:
        self.tokens[user] = self.tokens.get(user, 0) + tokens


usage = Usage()
app = FastAPI()


def get_model() -> Model:
    raise NotImplementedError("Connect the real client here")


def current_user(x_user: Annotated[str, Header()]) -> str:
    return x_user          # for the example only: check a real session or token here


@app.post("/ask")
async def ask(
    question: Question,
    user: Annotated[str, Depends(current_user)],
    model: Annotated[Model, Depends(get_model)],
) -> StreamingResponse:
    if usage.left(user) <= 0:
        raise HTTPException(429, "You've reached today's limit. It resets at midnight UTC.")

    async def body() -> AsyncIterator[str]:
        size = len(question.text)
        try:
            async for piece in model.stream(question.text):
                size += len(piece)
                yield piece
        except Exception:
            log.exception("model call failed")       # details for us, not for the user
            yield f"\n\n{FALLBACK}"
        finally:
            usage.add(user, size // 3)               # rough. Use message.usage with the real client

    return StreamingResponse(body(), media_type="text/plain; charset=utf-8")


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}
```
```python title="test_api.py" test
import pytest
from fastapi.testclient import TestClient

import api


class FakeModel:
    def __init__(self, pieces, error=None):
        self.pieces, self.error = pieces, error

    async def stream(self, text):
        for piece in self.pieces:
            yield piece
        if self.error:
            raise self.error


@pytest.fixture
def client():
    api.usage.tokens.clear()
    yield TestClient(api.app)
    api.app.dependency_overrides.clear()


def use(model):
    api.app.dependency_overrides[api.get_model] = lambda: model


def ask(client, text="Hello", user="asha"):
    return client.post("/ask", json={"text": text}, headers={"x-user": user})


def test_streams_the_answer(client):
    use(FakeModel(["Hel", "lo"]))
    assert ask(client).text == "Hello"


def test_a_failure_halfway_gives_a_clear_message_and_no_details(client):
    use(FakeModel(["Partly "], RuntimeError("secret-host refused")))
    text = ask(client).text
    assert text.startswith("Partly ")
    assert api.FALLBACK in text
    assert "secret-host" not in text


def test_a_user_over_the_limit_is_stopped_and_others_are_not(client):
    use(FakeModel(["ok"]))
    api.usage.add("asha", api.DAILY_TOKENS)
    assert ask(client).status_code == 429
    assert ask(client, user="ben").status_code == 200


def test_empty_and_huge_questions_are_refused(client):
    use(FakeModel(["ok"]))
    assert ask(client, text="").status_code == 422
    assert ask(client, text="x" * 4_001).status_code == 422
```

Notice the failure in the middle of an answer. The status 200 was sent long ago, so you can't change it to an error. Say what happened in the stream.

The health check doesn't call the model. If it did, a slow provider would make your platform restart healthy containers.

## Configuration and secrets

Keep the model name, the limits and the prompt version in configuration, so that you can change them without touching code. Keep the API key in your platform's secret store. Use a separate key for each environment, with its own spending limit, so that a mistake in testing can't use up the production budget.

## Package it

```docker title="Dockerfile"
FROM ghcr.io/astral-sh/uv:python3.15-trixie-slim AS build
WORKDIR /app
COPY pyproject.toml uv.lock ./
RUN uv sync --locked --no-dev --no-install-project
COPY src ./src
COPY prompts ./prompts

FROM python:3.15-slim-trixie
WORKDIR /app
RUN useradd --system app
COPY --from=build /app /app
USER app
ENV PATH="/app/.venv/bin:$PATH" PYTHONPATH="/app/src"
CMD ["uvicorn", "assistant.api:app", "--host", "0.0.0.0", "--port", "8000"]
```

The prompts are part of the release, like code. If someone edits them in a database in production, you can't reproduce yesterday's behaviour.

## CI with two speeds

- **For every pull request:** lint, types, and tests with a fake model. Seconds, and free.
- **Before a release, or when a prompt changes:** the [evaluation](chapter:evaluation-security) with the real model. Minutes, and it costs money.

Keep the second one away from code by people you don't know. A pull request from outside must never be able to read your key.

## Limits and retries

The API limits requests and tokens per minute. Beyond that, you get status 429. The SDK waits and tries again twice on its own. For more than that:

- Limit how many calls run at once. A queue does this well.
- Don't stack retries. Three layers that each try three times make 27 calls.
- Move work that can wait to the [batch API](chapter:advanced-api), at half the price.

## Keeping the cost in view

Calculate what one use of a feature costs. Multiply by the number of uses. Do that **before** you launch:

```python title="cost.py" run
PRICES = {"claude-opus-5-5": (4.00, 20.00), "claude-haiku-5-5": (0.10, 0.50)}   # dollars per million tokens


def monthly_cost(model: str, tokens_in: int, tokens_out: int, uses_per_day: int) -> float:
    price_in, price_out = PRICES[model]
    one = (tokens_in * price_in + tokens_out * price_out) / 1_000_000
    return one * uses_per_day * 30


for model in PRICES:
    print(f"{model:<18} ${monthly_cost(model, 6_000, 500, 2_000):>9,.2f} a month")
```
```text
claude-opus-5-5    $ 2,040.00 a month
claude-haiku-5-5   $    51.00 a month
```

These are list prices from December 2026, without caching, and Haiku's price is for prompts of up to 100,000 tokens. The order in which to save:

1. **Cache** the part of the prompt that never changes.
2. **Send less**: fewer passages, shorter history.
3. **Try a smaller model or a lower effort** for the simple steps, and check with your evaluation.
4. **Batch** what nobody is waiting for.

Also set a spending limit in the Claude Console. It's your last line of defence against a loop that runs all night.

## Models change

Your model will be retired one day. Anthropic announces it in advance, and a newer one is usually better, but not for every prompt. So have a routine:

1. Keep the model's name in one place.
2. Run your evaluation with the new model, and read the failures.
3. Simplify. Instructions that the old model needed can make a new one worse.
4. Send a small share of traffic to it, and compare quality, speed and cost.
5. Switch, and keep the way back for a week.

The API has versions too. Version 2026-10-21, for example, rejects `temperature`. Pin your SDK version in the lock file, and read the changelog when you update it.

## When something's wrong

| What you see | Look first at |
|---|---|
| 401 errors after a release | Is the key there, and for the right environment? |
| 429 errors at busy times | Requests at once, retries on top of retries |
| Slow answers | Output length, effort, number of tool steps |
| Answers cut off | `stop_reason` is `max_tokens` |
| Cost doubled without more users | Is the cache still being used? Did something add a date at the start of the prompt? |
| Worse answers without a release | Your documents, the index, or new kinds of questions |

Write your own version of this table as you learn. That's a runbook, and someone will be grateful for it at two in the morning.

## Summary

- The server keeps the key, streams short answers and queues long jobs.
- Limit each user, plan for failure halfway, and keep details out of messages to users.
- Version the prompts with the code, and run evals before a release.
- Work out the cost before you launch, and set a hard limit.
- Treat a new model like any other risky release.

## References

- [Rate limits](https://platform.claude.com/docs/en/api/rate-limits) and [errors](https://platform.claude.com/docs/en/api/errors)
- [Pricing](https://platform.claude.com/docs/en/about-claude/pricing)
- [Model overview](https://platform.claude.com/docs/en/about-claude/models/overview)
- [The Twelve-Factor App](https://12factor.net/), on configuration, processes and logs
