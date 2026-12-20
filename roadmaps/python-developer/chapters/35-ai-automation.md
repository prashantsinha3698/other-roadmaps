---
title: Python for AI, automation and modern development
article: Where to take your Python next
description: Call an LLM, search your own documents, process data, run scheduled jobs and write a small MCP server. One working taste of each, and where to go deeper.
phase: 7
level: advanced
minutes: 360
requires: [files-apis-automation, testing-quality, databases-async]
why: You can now build, ship and run software. This chapter adds language models to it, and shows how much of the work around them is ordinary engineering that you already know.
objectives:
  - "Call a language model from Python, and treat its reply as untrusted input"
  - "Explain retrieval, and build the simplest version"
  - "Process a file that's larger than memory"
  - "Run a job on a schedule without overlapping or losing work"
outcome: You've built a small version of each kind of program, and you know which one to take further.
topics: [LLM APIs, Claude API, AI applications, RAG, MCP servers, Workflow automation, Data processing, Scheduled jobs, Integrations, Quantitative development, Paper trading]
related:
  - { to: "chapter:claude-developer/first-api-call", why: "The full version of the LLM section: streaming, tools, errors and cost." }
  - { to: "chapter:agentic-ai/building-mcp-servers", why: "From the ten-line server here to one you could give to other people." }
  - { to: "chapter:claude-developer/rag", why: "Retrieval with embeddings, re-ranking and citations." }
versions: anthropic 2.21 and mcp 2.3
checked: 2026-12-20
exercise:
  title: Pick one and finish it
  goal: "Choose the section that interested you most, and turn its example into something you'd use."
  steps:
    - "Pick one: the assistant, the document search, the data job or the MCP server."
    - "Replace the made-up data with something of your own. Remove anything private first."
    - "Add at least three tests that run without a network or an API key."
    - "Write a README with how to run it and what it doesn't do."
  expected: "A repository that someone else can run in five minutes."
  hints:
    - "To test code that calls a model, pass the client in, and give the test a fake one that returns a fixed reply."
    - "If you can't decide, take the data job. Nearly every workplace has a messy CSV."
  checklist:
    - "No keys or private data in the repository"
    - "It handles one realistic failure, such as a bad row or a rate limit"
    - "The README says what hasn't been tested"
  challenge: "Put it on a schedule, and have it tell you when it fails. A job that fails silently is worse than no job."
---

Python is the common language of several fields that otherwise have little in common. You don't need all of them. Each section below is a small sample with a link to the next step.

## Calling a language model

A model behind an API is one more web service: you send text and get text back. Anthropic's Python library handles the HTTP part.

```bash
uv add anthropic
ant auth login          # or set ANTHROPIC_API_KEY
```

```python title="assistant.py" check
from typing import Literal

import anthropic
from pydantic import BaseModel


class Ticket(BaseModel):
    category: Literal["billing", "bug", "question", "other"]
    urgent: bool
    summary: str


def classify(message: str, client: anthropic.Anthropic) -> Ticket:
    response = client.messages.parse(
        model="claude-opus-5-5",
        max_tokens=2000,
        system="You sort customer messages for a support team. Summarise in one short sentence.",
        messages=[{"role": "user", "content": message}],
        output_format=Ticket,
    )
    if response.parsed_output is None:
        raise ValueError(f"No usable answer (stop reason: {response.stop_reason})")
    return response.parsed_output


if __name__ == "__main__":
    try:
        print(classify("I was charged twice this month and need it fixed today", anthropic.Anthropic()))
    except anthropic.APIStatusError as error:
        print("The API said no:", error.status_code, error.message)
    except anthropic.APIConnectionError:
        print("Couldn't reach the API. Check your connection.")
```

You describe the shape you want as a Pydantic model, and get an object instead of text to pick apart. The shape is guaranteed. The *judgement* isn't: the model can put a message in the wrong category. So let a program act on the answer only where a mistake is cheap, and have a person confirm the rest.

Each call costs money and takes a second or more. Check the [pricing page](https://platform.claude.com/docs/en/about-claude/pricing), and set a spending limit before you put a call inside a loop. The [Claude Developer roadmap](chapter:claude-developer/first-api-call) takes it from here.

## Answering from your own documents

A model hasn't read your company handbook. **Retrieval-augmented generation** (RAG) means finding the relevant passages first, then including them in the question.

```flow LR "RAG: search first, then ask"
q[Question] -> s*[Search your documents]
d~[Documents|split into passages] -> s
s -> p[Best 3 passages]
p -> m[Model]: plus the question
m -> a+[Answer with sources]
```

The search part is ordinary programming. Here's a small version that scores passages by shared words, and gives rare words more weight:

```python title="retrieve.py" run
import math
import re
from collections import Counter

PASSAGES = {
    "leave.md": "Employees get 24 days of paid leave each year. Unused leave expires in March.",
    "laptops.md": "Laptops are replaced every four years. Report a damaged laptop to IT.",
    "travel.md": "Book travel through the portal. Meals are paid up to 1500 rupees a day.",
}


def words(text: str) -> list[str]:
    return re.findall(r"[a-z0-9]+", text.lower())


def search(question: str, passages: dict[str, str], k: int = 2) -> list[tuple[str, float]]:
    docs = {name: Counter(words(text)) for name, text in passages.items()}

    def rarity(word: str) -> float:
        containing = sum(1 for counts in docs.values() if word in counts)
        return math.log((len(docs) + 1) / (containing + 1))

    scores = {name: sum(rarity(w) for w in set(words(question)) if w in counts) for name, counts in docs.items()}
    ranked = sorted(scores.items(), key=lambda item: -item[1])
    return [(name, round(score, 2)) for name, score in ranked[:k] if score > 0]


print(search("How many days of paid leave do I get?", PASSAGES))
print(search("When can I get a new notebook?", PASSAGES))
```
```text
[('leave.md', 3.06), ('travel.md', 0.29)]
[('leave.md', 0.69), ('laptops.md', 0.29)]
```

The second answer is wrong, and it's useful to see why. "Notebook" never appears in the laptop policy, so word matching can't connect them. The leave policy won because it contains "get", and the laptop policy scored only for the word "a". **Embeddings** solve this by comparing meaning rather than spelling. [The RAG chapter](chapter:claude-developer/rag) uses both.

## Giving an AI assistant a tool

The **Model Context Protocol** (MCP) is a standard way to offer functions to AI applications. You write a server once, and any app that speaks the protocol can use it.

```python title="server.py"
from mcp.server import MCPServer

mcp = MCPServer("stock")
STOCK = {"pen": 40, "notebook": 0}


@mcp.tool()
def check_stock(item: str) -> str:
    """Look up how many of an item are in stock. Use the singular name, such as 'pen'."""
    if item not in STOCK:
        return f"Unknown item '{item}'. Known items: {', '.join(sorted(STOCK))}"
    return f"{item}: {STOCK[item]} in stock"


if __name__ == "__main__":
    mcp.run()
```

```python title="try_server.py" run
import asyncio

from mcp import Client

from server import mcp


async def main() -> None:
    async with Client(mcp) as client:
        print([tool.name for tool in (await client.list_tools()).tools])
        result = await client.call_tool("check_stock", {"item": "pens"})
        print(result.content[0].text)


asyncio.run(main())
```
```text
['check_stock']
Unknown item 'pens'. Known items: notebook, pen
```

The type hints and the docstring become the description that the model reads. That's why the unknown-item reply lists what *is* known: the reader is a program that can try again. The [Agentic AI roadmap](chapter:agentic-ai/building-mcp-servers) builds a full server with permissions.

## Processing data that doesn't fit in memory

You don't need a data platform for a 5 GB file. You need to avoid reading it all at once. A generator hands over one row at a time:

```python title="summarise.py" run
import csv
import io
from collections import defaultdict
from collections.abc import Iterable, Iterator

SAMPLE = """city,amount
Pune,1200
Delhi,oops
Pune,300
Delhi,500
"""


def valid_rows(lines: Iterable[str], rejected: list[str]) -> Iterator[tuple[str, float]]:
    for number, row in enumerate(csv.DictReader(lines), start=2):
        try:
            yield row["city"], float(row["amount"])
        except ValueError:
            rejected.append(f"line {number}: amount {row['amount']!r}")


rejected: list[str] = []
totals: defaultdict[str, float] = defaultdict(float)
for city, amount in valid_rows(io.StringIO(SAMPLE), rejected):
    totals[city] += amount

print(dict(totals))
print("rejected:", rejected)
```
```text
{'Pune': 1500.0, 'Delhi': 500.0}
rejected: ["line 3: amount 'oops'"]
```

Swap `io.StringIO(SAMPLE)` for an open file, and memory use stays flat whatever the size. Report the rejected rows every time. A total that silently skipped 8% of the data is worse than an error.

When questions get more complicated than sums and groups, look at **Polars** or **pandas** for tables in memory, and **DuckDB** for running SQL straight on CSV and Parquet files.

## Scheduled jobs

A schedule is the easy part. These questions decide whether you can trust it:

- **What if the last run is still going?** Take a lock, or skip this turn.
- **What if it fails halfway?** Make it safe to run again, as in [the files and APIs chapter](chapter:files-apis-automation).
- **Who finds out?** Send an alert on failure, and also when a run that should have happened didn't.
- **Which time zone?** Schedule in UTC. Clocks change, and 2:30 a.m. can happen twice or not at all.

Cron or a scheduled GitHub Actions workflow covers simple cases. When jobs depend on each other and need retries and history, look at Prefect, Airflow or Temporal.

## A short word about trading code

Python is widely used for quantitative finance, and it's a popular first project. If it interests you, start with the engineering: fetch prices, store them, calculate a moving average, and test that your calculation never uses information from the future. That last mistake, called **look-ahead bias**, makes bad strategies look brilliant.

Many brokers offer an API and a **paper trading** account that simulates orders with no real money. Use only that while you learn. Nothing here is financial advice, and a strategy that worked on old data tells you little about next month.

## Choosing your direction

| If you enjoyed | Look at | Then build |
|---|---|---|
| The assistant or the search | [Claude Developer roadmap](chapter:claude-developer/llms-and-claude) | An assistant that cites its sources |
| The MCP server | [Agentic AI roadmap](chapter:agentic-ai/llms-and-agents) | A server for a tool you use daily |
| The data job | [NumPy and pandas](chapter:numpy-pandas), [data engineering](chapter:data-engineering) | A report that updates itself |
| The price data | Statistics, NumPy, market structure | A backtester with realistic costs |
| The search in documents | [RAG](chapter:rag), next in this roadmap | A search with a measured hit rate |

You'll find more about directions, and how to show your work, in [the career chapter](chapter:career).

## Common mistakes

- **Trying all five at once.** Finish one small thing in one area.
- **Trusting model output because it looks confident.** Validate it like any other outside input.
- **Reaching for AI where a rule would do.** If `if amount > 1000` answers it, that's faster, free and always the same.
- **Skipping the tests because it's "just a script".** Scripts that work get reused.

## Summary

- An LLM call is an API call with uncertain content. Structure the output, and check it.
- Retrieval is search, and you can build a small one yourself.
- Process large data a row at a time, and report what you rejected.
- For scheduled work, plan for overlap, failure and silence.

## References

- [Claude API documentation](https://platform.claude.com/docs/en/home)
- [MCP Python SDK](https://py.sdk.modelcontextprotocol.io/)
- [Polars user guide](https://docs.pola.rs/) and [DuckDB's Python guide](https://duckdb.org/docs/stable/clients/python/overview)
- [GitHub Actions: scheduled workflows](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule)
