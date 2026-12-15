---
title: Agent frameworks
article: "Choosing an AI Agent Framework: LangGraph vs SDK-Based Approaches"
description: What LangGraph, LangChain, the Claude Agent SDK and the OpenAI Agents SDK take off your hands, what they cost you, and when plain code is enough.
phase: 2
level: intermediate
minutes: 420
requires: [tool-calling]
why: A framework shapes your code for years. If you've built the loop yourself once, you can see what each one really adds, and choose by need and not by popularity.
objectives:
  - "Say what a framework does, compared with your own loop"
  - "Build the same task with and without one"
  - "Compare state, approval, persistence and vendor ties"
  - "Keep your tools and tests independent of the choice"
outcome: You can recommend a framework, or none, for a given project, and name the price of that choice.
topics: [Framework architecture, Agent runtime, Orchestration, State, Tool integration, Memory, Persistence, Evaluation, Framework limitations, Vendor dependencies, Production trade-offs]
related:
  - { to: "chapter:claude-developer/agent-sdk", why: "The Claude Agent SDK in detail." }
  - { to: "guide:choosing-an-architecture", why: "First decide on the design, then on the framework." }
versions: Python 3.15, LangGraph 1.3, openai-agents 0.27, claude-agent-sdk 0.2
checked: 2026-12-15
exercise:
  title: The same agent twice
  goal: "Find out for yourself what a framework gives you, and what it takes."
  steps:
    - "Take the refund task from this chapter, with your own tools."
    - "Build it with the plain loop from chapter 1 and the toolbox from chapter 4."
    - "Build it with one framework of your choice."
    - "Stop both in the middle, and try to continue. What happens?"
    - "Change the model or the provider in both. How many lines change?"
    - "Write a recommendation of half a page."
  expected: "Two working versions that use the same tool functions and the same tests, and a comparison table."
  hints:
    - "Keep the tools in their own file, without importing a framework there."
    - "Look at the complete prompt that the framework sends. That's often a surprise."
  checklist:
    - "Both versions pass the same tests"
    - "I know what happens after a crash in each version"
    - "My recommendation names a disadvantage"
  challenge: "Build it with a second framework. Which parts of your code survived the move?"
---

By now you've written an agent loop and a careful toolbox, in well under 200 lines. So why use a framework? Because the loop isn't the hard part. Waiting two days for an approval, continuing after a crash, and seeing what happened in a run are harder.

## What a framework can do for you

- run the loop and convert your functions into tool descriptions
- keep **state**, and save it so that a run can continue
- pause for a person
- pass work between agents
- record each step, so that you can look at it later

It also costs something: another dependency that changes, an extra layer when you're looking for a bug, and prompts that you didn't write.

## Four options, and what they are

They aren't four versions of the same thing.

| | What it is | Strong at | Think about |
|---|---|---|---|
| **LangGraph** | A runtime for workflows, as a graph of steps and state | Long runs, pauses, resuming, mixing fixed and free steps | You design the graph, and learn its terms |
| **LangChain** | A framework with a ready-made agent and many integrations, built on LangGraph | A quick start, changing providers | More layers between you and the model |
| **Claude Agent SDK** | Claude Code's engine as a library | Agents that work with files, code and a shell | Made for Claude. It starts a separate process |
| **OpenAI Agents SDK** | A small library: agents, hand-overs, guardrails, tracing | Clear multi-agent apps with little code | Designed around OpenAI. Other models are possible through adapters, but not every feature works with them |

LangGraph describes itself as [low-level, and not tied to a certain agent design](https://docs.langchain.com/oss/python/langgraph/overview). You can use it without LangChain.

There are others. [Pydantic AI](https://pydantic.dev/docs/ai/overview/) fits well if you value typed Python, and Google's [ADK](https://adk.dev/) if you work in its cloud. The questions below apply to them too.

## The task

*Look up an order. If a refund is due, ask a person. Then pay it out.* The person may answer tomorrow.

### Without a framework

The steps are known, so this doesn't even need a loop. What it needs is a place to keep the state:

```python title="plain.py" run
import json
import sqlite3

db = sqlite3.connect(":memory:")
db.execute("CREATE TABLE runs (id TEXT PRIMARY KEY, step TEXT, data TEXT)")


def save(run_id: str, step: str, data: dict) -> None:
    with db:
        db.execute("INSERT OR REPLACE INTO runs VALUES (?, ?, ?)", (run_id, step, json.dumps(data)))


def start(run_id: str, order_id: str) -> str:
    data = {"order_id": order_id, "amount": 1200}        # here a model or a tool would do the work
    save(run_id, "waiting", data)
    return f"Refund {data['amount']} for order {order_id}?"


def resume(run_id: str, answer: str) -> str:
    step, raw = db.execute("SELECT step, data FROM runs WHERE id = ?", (run_id,)).fetchone()
    if step != "waiting":
        return f"already {step}"
    step = "refunded" if answer == "yes" else "refused"
    save(run_id, step, json.loads(raw))
    return step


print(start("r1", "1042"))
print(resume("r1", "yes"))
print(resume("r1", "yes"))
```
```text
Refund 1200 for order 1042?
refunded
already refunded
```

It's clear, and it has no dependencies. With three steps, it's probably the right choice. With fifteen steps, branches and parallel work, you'd slowly be writing your own framework.

### With LangGraph

Each step is a function that receives the state and returns changes to it:

```python title="refund_graph.py" run
from typing import TypedDict

from langgraph.checkpoint.memory import InMemorySaver
from langgraph.graph import END, START, StateGraph
from langgraph.types import Command, interrupt


class State(TypedDict, total=False):
    order_id: str
    amount: int
    result: str


def look_up(state: State) -> State:
    print("looking up", state["order_id"])
    return {"amount": 1200}


def approve(state: State) -> Command:
    answer = interrupt({"question": f"Refund {state['amount']} for order {state['order_id']}?"})
    if answer == "yes":
        return Command(goto="pay")
    return Command(goto=END, update={"result": "refused"})


def pay(state: State) -> State:
    return {"result": f"refunded {state['amount']}"}


builder = StateGraph(State)
builder.add_node("look_up", look_up)
builder.add_node("approve", approve, destinations=("pay", END))
builder.add_node("pay", pay)
builder.add_edge(START, "look_up")
builder.add_edge("look_up", "approve")
builder.add_edge("pay", END)
graph = builder.compile(checkpointer=InMemorySaver())

run = {"configurable": {"thread_id": "refund-1042"}}
paused = graph.invoke({"order_id": "1042"}, run)
print(paused["__interrupt__"][0].value["question"])

# Later, when somebody has answered:
print(graph.invoke(Command(resume="yes"), run)["result"])
```
```text
looking up 1042
Refund 1200 for order 1042?
refunded 1200
```

“looking up” appears only once. After the pause, the graph continued from its saved state. For real use, replace `InMemorySaver` with a checkpointer that writes to a database. Otherwise the state is gone when the process ends.

> [!WARNING]
> When a run resumes, the step that was interrupted **starts again from its beginning**. So don't put anything with side effects before `interrupt`, or make it [safe to repeat](chapter:tool-calling).

### With the OpenAI Agents SDK

Here the model chooses the steps, and the library pauses before any tool that needs approval:

```python title="refund_agent.py" check
import asyncio

from agents import Agent, Runner, function_tool


@function_tool
def get_order(order_id: str) -> str:
    """Looks up one order by its four-digit number."""
    return "Order 1042: paid 1200, returned on 3 December"


@function_tool(needs_approval=True)
def refund(order_id: str, amount: int) -> str:
    """Refunds an order. A person approves each refund."""
    return f"Refunded {amount} for order {order_id}"


agent = Agent(
    name="Refunds",
    instructions="Look up the order first. Refund only returned orders.",
    tools=[get_order, refund],
)


async def main() -> None:
    result = await Runner.run(agent, "Please refund order 1042", max_turns=8)
    while result.interruptions:
        state = result.to_state()
        for request in result.interruptions:
            answer = input(f"{request.name} {request.arguments}? (yes/no) ")
            if answer == "yes":
                state.approve(request)
            else:
                state.reject(request)
        result = await Runner.run(agent, state)
    print(result.final_output)


if __name__ == "__main__":
    asyncio.run(main())
```

It's short and easy to read. This sample needs an OpenAI API key and costs a little to run. It has been type-checked for this chapter, but not run against the API.

### With the Claude Agent SDK

It takes the same approach, with permissions and hooks in place of `needs_approval`. It's especially useful if the agent should also read files or run commands. [Chapter 9 of the Claude roadmap](chapter:claude-developer/agent-sdk) builds one.

## How to choose

```flow TB "Start with the need"
a[Are the steps known?] -> b[Few steps,|no long pauses]: yes
a -> c[Does it work with|files and a shell?]: no
b -> plain+[Plain code]: yes
b -> lg[LangGraph or a|workflow engine]: no
c -> cas[Claude Agent SDK]: yes
c -> d[One provider,|simple hand-overs?]: no
d -> oai[That provider's SDK]: yes
d -> lg: no
```

It's a starting point, and not a law. These questions matter more:

1. **What happens after a crash in the middle?** Try it. Don't just read about it.
2. **Can I see exactly what's sent to the model?** If not, you can't debug it.
3. **How would I change the model or the provider?** Ask this even if you don't plan to.
4. **How do I test it without a model?**
5. **How often has it broken existing code in the last year?** Read the changelog.
6. **Does my team understand it?** That counts for more than one extra feature.

Stars on GitHub answer none of them. They show that many people have looked at something.

## Vendor ties

There are three kinds: to a **model**, because your prompts and tests are tuned to it; to a **framework**, because your code is built from its parts; and to a **platform**, such as hosted tracing or hosted sessions. The last is the easiest to overlook, because it starts as a setting.

You can keep the price low. Write tools as ordinary functions, without framework imports. Keep prompts in files. Keep your test cases as data. Then a change means rewriting the glue, and not the application.

## What no framework does for you

Good tools, the right permissions, a test set, and the decision of whether an agent is needed at all. If a demo is impressive and your own version isn't, the framework is rarely the reason.

## Common mistakes

- **Choosing before building.** Write a small version by hand first. Then you know what's missing.
- **Using everything.** Nobody has to use memory, hand-overs and guardrails just because they're there.
- **Not pinning versions.** These libraries change quickly. Pin them, and update on purpose with your tests.

## Summary

- The loop is easy. State, pauses, recovery and visibility are what frameworks are for.
- LangGraph gives control over long workflows. The SDKs give a ready loop, closer to one provider.
- Plain code is a full answer for short, known steps.
- Keep tools, prompts and tests outside the framework.

## References

- [LangGraph persistence](https://docs.langchain.com/oss/python/langgraph/persistence) and [interrupts](https://docs.langchain.com/oss/python/langgraph/interrupts)
- [Frameworks, runtimes and harnesses](https://docs.langchain.com/oss/python/concepts/products), LangChain's own comparison of its products
- [OpenAI Agents SDK](https://openai.github.io/openai-agents-python/) and its page on [human approval](https://openai.github.io/openai-agents-python/human_in_the_loop/)
- [Claude Agent SDK](https://code.claude.com/docs/en/agent-sdk/overview)
