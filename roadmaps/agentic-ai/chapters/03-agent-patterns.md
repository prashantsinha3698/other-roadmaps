---
title: Agent architecture and design patterns
article: How to Design a Reliable AI Agent Architecture
description: "Seven patterns, from a simple chain to a supervisor: what each is good for, how it fails, and how to combine them."
phase: 2
level: intermediate
minutes: 360
requires: [prompting-agents]
why: Nearly every agent system is a combination of a few patterns. If you know them, you can choose the simplest that works, and explain why you didn't choose the others.
objectives:
  - "Recognise and build the common patterns"
  - "Compare them by cost, speed and reliability"
  - "Add checks at the points where errors would spread"
  - "Decide what state to keep, and where"
outcome: You can draw two designs for a problem, estimate their cost, and defend one of them.
topics: [Single-agent systems, Agent loops, ReAct, Planning and execution, Chaining, Routing, Parallelisation, Supervisors, Reflection, Validation, State management, Workflow versus agent]
related:
  - { to: "guide:choosing-an-architecture", why: "The same knowledge as decision charts." }
  - { to: "chapter:multi-agent-systems", why: "Supervisors and workers in depth." }
versions: Python 3.15
checked: 2026-12-15
exercise:
  title: One problem, three designs
  goal: "Feel the differences between patterns, with the same task each time."
  steps:
    - "Take a task such as: answer a customer's email using five policy documents."
    - "Build it as a chain with a check between the steps."
    - "Build it with a router in front, for three kinds of email."
    - "Build it as a single agent with a search tool."
    - "Run 20 emails through all three. Note right answers, calls, time and cost."
    - "Write half a page: which would you ship, and what would make you change your mind?"
  expected: "A comparison table with your own numbers, and a recommendation that follows from them."
  hints:
    - "Use the same model everywhere, or you'll be comparing models."
    - "Count the cost for each *right* answer."
  checklist:
    - "All three use the same test emails"
    - "Each design has a limit and an exit for failure"
    - "My recommendation mentions a disadvantage"
  challenge: "Combine two of them, so that easy emails take the cheap path and hard ones go to the agent."
---

Architecture sounds like something for large systems. Here it means one thing: **where does the model decide, and where does your code?** The more the code decides, the more predictable the result. The more the model decides, the more unusual cases it can handle.

Start at the top of this list, and go down only when you have to.

## 1. Chain

One step after another. Each gets the result of the one before.

```flow LR "Simple, and you can check between the steps"
in[Request] -> a[Extract facts]
a -> g*[Check|with code]
g -> b[Write draft]
g --> stop~[Stop or ask]: facts missing
b -> out+[Result]
```

**Good for** tasks that always have the same parts. **Fails when** an early error is passed on, so put a check after the first step. Checks with code are the best, because they're free and always the same.

## 2. Router

A first step chooses the path. After that, each path is simple.

**Good for** clearly different kinds of requests, and for sending easy ones to a cheap model. **Fails when** a request fits two categories or none. So always have an “other” path, and measure the router by itself.

```python title="router.py" run
from collections.abc import Callable

Handler = Callable[[str], str]


def classify(text: str) -> tuple[str, float]:
    """Stands in for a small, cheap model that returns a label and how sure it is."""
    words = text.lower()
    if "refund" in words and "password" in words:
        return "refund", 0.55
    if "refund" in words:
        return "refund", 0.97
    if "password" in words:
        return "account", 0.95
    return "other", 0.40


HANDLERS: dict[str, Handler] = {
    "refund": lambda text: "refund workflow",
    "account": lambda text: "account help page",
}


def route(text: str, min_sure: float = 0.8) -> str:
    label, sure = classify(text)
    handler = HANDLERS.get(label)
    if handler is None or sure < min_sure:
        return "a person"
    return handler(text)


for text in ("I want a refund", "I forgot my password", "Refund me, and my password fails", "Hello?"):
    print(f"{text:<35} -> {route(text)}")
```
```text
I want a refund                     -> refund workflow
I forgot my password                -> account help page
Refund me, and my password fails    -> a person
Hello?                              -> a person
```

> [!NOTE]
> Models can give a number for how sure they are, but that number is often too high. Find your limit by testing. Don't just assume that 0.8 means 80%.

## 3. Parallel steps

Independent parts run at the same time, and code combines the results. There are two versions: **splitting**, such as checking a contract for five different risks, and **voting**, where the same question is asked several times and the majority counts.

**Good for** speed and for separate points of view. **Fails when** the parts do depend on each other, or when nobody planned how to combine contradictory results. Voting also multiplies the cost, and doesn't help against a mistake that the model makes every time.

## 4. Generate and check

One step produces, another criticises, and the first improves. This is also called **reflection** or evaluator–optimiser.

```flow LR "A loop needs a limit"
task[Task] -> gen*[Produce]
gen -> check[Check]
check -> out+[Done]: good enough
check --> gen: specific criticism
check --> person[A person]: after 3 rounds
```

**Good for** results that have clear criteria. It's strongest if the check is **real**: run the tests, validate the schema, calculate the sum. A model that judges its own text tends to find it fine. **Fails when** the criticism is vague. “Make it better” just produces something different.

```python title="refine.py"
from collections.abc import Callable
from dataclasses import dataclass


@dataclass(frozen=True)
class Outcome:
    result: str
    accepted: bool
    rounds: int


def refine(
    produce: Callable[[list[str]], str],
    check: Callable[[str], list[str]],
    max_rounds: int = 3,
) -> Outcome:
    """`check` returns a list of specific problems. An empty list means accepted."""
    problems: list[str] = []
    result = ""
    for round_number in range(1, max_rounds + 1):
        result = produce(problems)
        new_problems = check(result)
        if not new_problems:
            return Outcome(result, True, round_number)
        if new_problems == problems:                    # no progress, so more rounds won't help
            return Outcome(result, False, round_number)
        problems = new_problems
    return Outcome(result, False, max_rounds)
```
```python title="test_refine.py" test
from refine import refine


def too_long(text):
    return [f"{len(text)} characters, at most 10 allowed"] if len(text) > 10 else []


def test_improves_until_the_check_passes():
    drafts = iter(["far too long a text", "still too long", "short"])
    outcome = refine(lambda problems: next(drafts), too_long)
    assert (outcome.result, outcome.accepted, outcome.rounds) == ("short", True, 3)


def test_passes_the_criticism_on():
    seen = []
    refine(lambda problems: seen.append(problems) or ("ok" if problems else "much too long text"), too_long)
    assert seen == [[], ["18 characters, at most 10 allowed"]]


def test_stops_when_nothing_changes():
    outcome = refine(lambda problems: "always the same text", too_long, max_rounds=10)
    assert not outcome.accepted
    assert outcome.rounds == 2
```

## 5. The single agent

This is the loop from [chapter 1](chapter:llms-and-agents). The model thinks, acts, looks at the result and continues. Research calls it **ReAct**, from “reasoning” and “acting”.

**Good for** tasks where each result decides the next step. **Fails when** it goes in circles, loses sight of the goal or stops too early. So it needs a limit on steps and cost, a clear definition of “finished”, and a check of the result.

One agent with good tools goes a long way. Try that before you think about several.

## 6. Plan, then execute

One step writes a plan, and others carry it out. The plan is data that your code can check, and that a person can approve.

**Good for** long tasks, and wherever somebody should agree first. **Fails when** reality doesn't follow the plan. So allow a new plan after a surprise, but limit how often.

## 7. Supervisor and workers

A leading agent splits the work, gives it to others and combines the results. Each worker has its own context and tools.

**Good for** broad tasks with independent parts, such as research. **Fails at** tasks where everything depends on everything else. It's also the most expensive and the hardest to debug. [Chapter 10](chapter:multi-agent-systems) covers it.

## Compared

| Pattern | Who decides | Cost | Predictable | Typical failure |
|---|---|---|---|---|
| Chain | Code | Low | High | Early error is passed on |
| Router | Model, once | Low | High | Wrong path |
| Parallel | Code | Medium | High | Contradictory results |
| Generate and check | Code, with model feedback | Medium | Medium | Vague criticism, endless rounds |
| Single agent | Model | Varies | Low | Circles, stops too early |
| Plan and execute | Model, then code | Medium | Medium | Plan doesn't fit any more |
| Supervisor | Several models | High | Low | Details lost in hand-overs |

These are general tendencies. Your own measurements count for more.

## Where to put checks

An error that's found early costs little. Put checks:

- after the first step, because everything else builds on it
- before anything that can't be undone
- at the end, against the original goal and not against the last message

Prefer code, then a different model, then the same model. And put a person where a mistake would be expensive.

## State

Write down what the system has to know, separately from the conversation: the goal, the plan, finished steps, results, cost so far. If that's a small typed object in a database, you can stop, resume, inspect and test. If it exists only in the chat history, you can't.

## An example, step by step

*Task: handle supplier invoices that arrive by email.*

1. **First idea:** an agent with access to email, accounting and the bank.
2. **What varies?** Only the layout of the documents. The steps are always the same.
3. **Better:** a chain. A model reads the fields, code checks the sums and the supplier number, and unclear cases go to a person. Payment stays where it is today.

There's no agent in the final version, and it's better for it: each step can be tested, and no email can persuade it to pay.

## Summary

- Design means deciding where the model chooses and where your code does.
- Begin with a chain, and move on only for a reason that you've seen in tests.
- Every loop needs a limit, and every router an “other”.
- Check early, before irreversible steps and at the end.
- Keep the state outside the conversation.

## References

- [Building effective agents](https://www.anthropic.com/engineering/building-effective-agents) describes most of these patterns
- [Workflows and agents](https://docs.langchain.com/oss/python/langgraph/workflows-agents) shows them in LangGraph
- [ReAct](https://arxiv.org/abs/2210.03629) and [Reflexion](https://arxiv.org/abs/2303.11366), two of the research papers behind them
