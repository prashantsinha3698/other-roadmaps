---
title: Multi-agent systems
article: "Multi-Agent Systems: When a Team Beats One Agent, and When It Doesn't"
description: "Supervisors, workers and reviewers: how to split work, pass it on, survive a failing worker, and keep time and cost under control."
phase: 4
level: advanced
minutes: 420
requires: [agent-patterns, skills-memory-subagents]
why: Several agents can work in parallel and check each other. They can also misunderstand each other, at several times the price. This chapter helps you tell in advance which it will be.
objectives:
  - "Decide whether a task can be divided"
  - "Write tasks and results as fixed contracts"
  - "Handle a worker that fails or is too slow"
  - "Keep a budget for the whole team"
outcome: You have a research workflow with three roles that still delivers a useful result if one worker fails, and you know what it costs compared with one agent.
topics: [Multi-agent architecture, Supervisor and workers, Collaboration, Routing, Parallel agents, Shared state, Communication, Task decomposition, Coordination, Failure recovery, Latency, Cost management]
related:
  - { to: "project:dev-workflow", why: "A development team of agents, with tests as the judge." }
  - { to: "chapter:claude-developer/subagents", why: "Ready-made subagents in Claude Code." }
versions: Python 3.15
checked: 2026-12-15
exercise:
  title: Researcher, analyst, reviewer
  goal: "Build a small research team, and find out whether it's better than one agent."
  steps:
    - "Choose a question that has three or four independent parts."
    - "Write the contract: what each role receives, and what it returns."
    - "Build it on the `run_team` function from this chapter."
    - "Let the reviewer see only the question, the report and the sources, and not the discussion."
    - "Make one researcher fail on purpose. What does the final report say?"
    - "Answer the same question with one agent. Compare quality, time and cost."
  expected: "Two reports for the same question, a table with time and cost, and a decision."
  hints:
    - "Let somebody who doesn't know which is which rate the two reports."
    - "If the roles need each other's details all the time, the task is divided in the wrong place."
  checklist:
    - "Each task can be understood without the conversation"
    - "A missing part is named in the report"
    - "There's one limit for the whole team"
    - "I know whether the team was worth its price"
  challenge: "Let two researchers work on the same part. How do you deal with contradictions?"
---

Companies work in teams, so why not agents? Because for agents, talking to each other is expensive. Each starts with an empty desk, and knows only what it's told. Every hand-over costs tokens, and loses details.

So the first rule is: **try one agent with good tools first.** Anthropic describes [its own research system](https://www.anthropic.com/engineering/multi-agent-research-system), which beat a single agent clearly in their tests, and which also used about 15 times as many tokens as a normal chat. That can be worth it, if the result is worth that much.

## When a team makes sense

| Good sign | Bad sign |
|---|---|
| The parts are independent | Each step needs the previous one's details |
| There's far more to read than fits in one context | Everything fits easily |
| An independent check is worth something | Nobody reads the result anyway |
| Different parts need different rights | All need the same |

The last row is often overlooked. An agent that reads web pages and one that may write to the CRM should be separate, so that a malicious page can't get at the CRM directly.

## Ways to organise it

**Supervisor and workers.** One leads, divides and combines. It's the most common form, and the easiest to understand.

**Hand-over.** One agent passes the whole conversation to another, as in a call centre. It's good for conversations with clear responsibilities.

**Pipeline.** Researcher, then analyst, then reviewer. It's basically a [chain](chapter:agent-patterns) in which each link is an agent.

**A free discussion** between equals sounds exciting. In practice, it's hard to control, and nobody is responsible for the result.

```flow TB "Researchers in parallel, then one after another"
q[Question] -> sup*[Supervisor|divides the question]
sup -> r1[Researcher|part 1]
sup -> r2[Researcher|part 2]
sup -> r3[Researcher|part 3]
r1 -> an[Analyst|writes the report]
r2 -> an
r3 -> an
an -> rev[Reviewer|checks claims and sources]
rev --> an: problems, once
rev -> out+[Report]
```

## Contracts instead of conversations

Agents shouldn't “chat”. Give every hand-over a fixed form:

- **Task:** goal, what's known, limits, expected result
- **Result:** findings, each with a source, open questions, how sure

That makes three things possible: your code can check a result, a worker can be repeated, and you can test each role alone.

Dividing the task is the supervisor's hardest job. “Research electric cars” given to three workers leads to three times the same report. “1. Prices, 2. Charging, 3. Insurance, each for Germany, as of today” doesn't.

## A team that survives failures

The coordination is ordinary code, and it's the part that has to be reliable. Here it runs workers in parallel, with a limit on how many run at once, a time limit, one retry and a shared budget:

```python title="team.py"
import asyncio
from collections.abc import Awaitable, Callable
from dataclasses import dataclass, field


@dataclass(frozen=True)
class Finding:
    claim: str
    source: str


@dataclass(frozen=True)
class Result:
    findings: list[Finding]
    cost: float


Worker = Callable[[str], Awaitable[Result]]


@dataclass
class TeamReport:
    results: dict[str, Result] = field(default_factory=dict)
    missing: dict[str, str] = field(default_factory=dict)        # which part, and why
    cost: float = 0.0


async def run_team(
    tasks: list[str],
    worker: Worker,
    budget: float,
    at_once: int = 3,
    seconds: float = 60,
    attempts: int = 2,
) -> TeamReport:
    report = TeamReport()
    slots = asyncio.Semaphore(at_once)

    async def work(task: str) -> None:
        reason = ""
        for _ in range(attempts):
            async with slots:
                if report.cost >= budget:
                    report.missing[task] = "budget used up"
                    return
                try:
                    result = await asyncio.wait_for(worker(task), seconds)
                except TimeoutError:
                    reason = "took too long"
                    continue
                except Exception as error:
                    reason = f"failed ({type(error).__name__})"
                    continue
            report.cost += result.cost
            if any(not finding.source for finding in result.findings):
                reason = "a claim has no source"
                continue
            report.results[task] = result
            return
        report.missing[task] = reason

    async with asyncio.TaskGroup() as group:
        for task in tasks:
            group.create_task(work(task))
    return report
```

```python title="test_team.py" test
import asyncio

from team import Finding, Result, run_team

GOOD = Result([Finding("costs 100", "example.com/prices")], cost=1.0)


def run(worker, tasks=("a", "b", "c"), **options):
    options.setdefault("budget", 100)
    return asyncio.run(run_team(list(tasks), worker, **options))


def test_one_failure_does_not_stop_the_others_and_is_reported():
    async def worker(task):
        if task == "b":
            raise ConnectionError
        return GOOD

    report = run(worker)
    assert set(report.results) == {"a", "c"}
    assert report.missing == {"b": "failed (ConnectionError)"}


def test_a_temporary_problem_is_tried_again():
    seen = []

    async def worker(task):
        seen.append(task)
        if len(seen) == 1:
            raise ConnectionError
        return GOOD

    assert run(worker, tasks=["a"]).missing == {}


def test_slow_workers_are_stopped():
    async def worker(task):
        await asyncio.sleep(1 if task == "a" else 0)
        return GOOD

    assert run(worker, seconds=0.02).missing == {"a": "took too long"}


def test_claims_without_a_source_are_refused_but_still_cost_money():
    async def worker(task):
        return Result([Finding("trust me", "")], cost=1.0)

    report = run(worker, tasks=["a"])
    assert report.missing == {"a": "a claim has no source"}
    assert report.cost == 2.0


def test_the_budget_is_for_the_whole_team():
    async def worker(task):
        return Result(GOOD.findings, cost=5.0)

    report = run(worker, budget=10, at_once=1)
    assert len(report.results) == 2
    assert report.missing == {"c": "budget used up"}


def test_no_more_than_the_allowed_number_run_at_once():
    running = most = 0

    async def worker(task):
        nonlocal running, most
        running += 1
        most = max(most, running)
        await asyncio.sleep(0.01)
        running -= 1
        return GOOD

    run(worker, tasks="abcdefgh", at_once=2)
    assert most == 2
```

`worker` can be any agent from any provider. The analyst receives `results` **and** `missing`, with the instruction to name the gaps. A report that says “no reliable data on insurance” is useful. One that silently leaves it out is dangerous.

The budget is checked before each start, so workers that are already running can go a little over it. That's accurate enough for most purposes.

## Shared state

If several agents change the same data, you get the classic problems: one overwrites the other, or works with old values. So let each one write only to its own place, and let one agent or your code combine it. For code, that means separate branches or folders.

## The reviewer

A second opinion is only worth something if it's independent. Give the reviewer the question, the report and the sources, but not the analyst's explanations. Ask for specific problems: *Which claim isn't supported by its source?* And wherever possible, let something objective decide, such as tests, calculations or a schema.

Allow one round of corrections. After that, a person should look at it.

## Time and cost

- **Time:** parallel work is as slow as its slowest worker. So the time limit matters more than the average.
- **Cost:** add up all agents, including failed attempts. The number that counts is the cost of a *useful result*.
- **Models:** researchers often manage with a smaller model. Planning and the final text benefit most from a strong one. Test it.
- **Limits:** one budget for the team. A limit for each agent isn't enough if the supervisor can start as many as it likes.

## Agents from different systems

What if the other agent belongs to another company? The [Agent2Agent protocol](https://a2a-protocol.org/latest/) (A2A) is an open standard for that: agents describe what they can do, and pass tasks to each other. MCP connects an agent to tools, and A2A connects agents to agents. Inside your own application, you need neither for this. A function call is enough.

## Common mistakes

- **Roles instead of tasks.** “CEO agent” and “marketing agent” sound nice, but they say nothing about what can be done in parallel.
- **The supervisor does the work itself**, or only passes messages on. Either way, one of them is superfluous.
- **Errors vanish.** A worker returns “I couldn't find anything”, and the report makes it “there's no evidence of risks”.
- **No trace across all agents.** Give each run one id, and save it with every step.

## Summary

- Use several agents for independent parts, lots of material, separate rights or independent checks.
- Pass on tasks and results in a fixed form, with sources.
- Expect failures, and name what's missing.
- One budget, one time limit and one trace for the whole team.
- Compare with a single agent before you decide.

## References

- [How we built our multi-agent research system](https://www.anthropic.com/engineering/multi-agent-research-system) by Anthropic
- [Agent orchestration](https://openai.github.io/openai-agents-python/multi_agent/) in the OpenAI Agents SDK
- [Multi-agent](https://docs.langchain.com/oss/python/langchain/multi-agent) in the LangChain documentation
- [Agent2Agent protocol](https://a2a-protocol.org/latest/)
