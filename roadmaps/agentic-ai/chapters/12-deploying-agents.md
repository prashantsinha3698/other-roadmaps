---
title: Deploying agentic applications
article: "Running Agents in Production: Queues, Saved Progress and a Plan for Bad Days"
description: "From a script to a service: background jobs that survive a crash, limits on cost, useful monitoring and what to do when something goes wrong."
phase: 4
level: advanced
minutes: 420
requires: [evaluation-guardrails, frameworks]
why: An agent runs for minutes, calls unreliable services and costs money at each step. A normal web request isn't made for that. The techniques for it are older than AI, and they work well.
objectives:
  - "Run agents as background jobs"
  - "Continue after a crash without doing anything twice"
  - "Limit cost for each run, each user and each day"
  - "Choose a few useful numbers and alerts"
  - "Prepare for incidents"
outcome: You can restart your server in the middle of a run, and nothing is lost or done twice.
topics: [Application architecture, Backend APIs, Background jobs, Queues, Persistent state, Deployment, Monitoring, Scaling, Retries, Cost management, Security, Incident handling, Reliability]
related:
  - { to: "chapter:claude-developer/deployment", why: "Containers, secrets and health checks for an AI service." }
  - { to: "chapter:python-developer/packaging-deployment", why: "Docker, logging and CI in general." }
  - { to: "project:crm-assistant", why: "Everything together, for a CRM." }
versions: Python 3.15
checked: 2026-12-15
exercise:
  title: Pull the plug
  goal: "Show that your agent survives a crash."
  steps:
    - "Put the job runner from this chapter behind an API with two endpoints: start a job, and ask for its status."
    - "Let an agent with at least four steps run in it. One of them writes something."
    - "Kill the process during the third step, and start it again."
    - "Check that the first two steps weren't repeated, and that the writing step happened exactly once."
    - "Set a budget of a few cents, and go over it on purpose."
    - "Write one page for emergencies: how do I notice, how do I stop it, whom do I tell?"
  expected: "A finished job in spite of the crash, a job that was stopped by its budget, and a page you'd be glad to have at 3 a.m."
  hints:
    - "The worst moment for a crash is between “done” and “noted”. Test exactly that."
    - "SQLite is enough for this exercise."
  checklist:
    - "The API answers straight away, and the work continues in the background"
    - "Nothing happened twice"
    - "There's a switch that stops all new runs"
    - "I can find every step of a job by its id"
  challenge: "Start two workers at the same time. Show that they never work on the same job."
---

On your laptop, an agent is a script: start it, wait, read the result. In operation, people close the browser, servers restart during a release, and a provider is unavailable for ten minutes. The agent itself hardly changes. Everything around it does.

## Away from the web request

A web request should be answered in seconds. An agent may need ten minutes. So separate taking the job from doing it:

```flow LR "The API only takes orders"
u[User] -> api[API|start, status, stop]
api -> q*[Job table|or queue]
q -> w1+[Worker]
q -> w2+[Worker]
w1 -> m[Model and tools]
w1 --> q: each step is saved
q --> api: status
```

1. `POST /jobs` saves the job, and returns an id **straight away**.
2. A **worker** picks it up, and carries it out step by step.
3. The user interface asks for the status, or gets updates by stream or email.

This way, you can restart the API and the workers separately, and add more workers if there's a lot to do.

## Save each step

If a worker crashes in step 7, nobody wants to pay for steps 1 to 6 again. So save the result of each step before the next one begins. This is called **durable execution**.

The worker also needs a **lease**: it reserves the job for a limited time, and extends that after each step. If it crashes, the lease runs out, and another one takes over.

```python title="jobs.py"
import json
import sqlite3
from collections.abc import Callable
from typing import Any

SCHEMA = """
CREATE TABLE IF NOT EXISTS jobs (
  id TEXT PRIMARY KEY, input TEXT, status TEXT DEFAULT 'waiting',
  lease_until REAL DEFAULT 0, attempts INTEGER DEFAULT 0, cost REAL DEFAULT 0, note TEXT DEFAULT '');
CREATE TABLE IF NOT EXISTS steps (job TEXT, name TEXT, result TEXT, PRIMARY KEY (job, name));
"""


class OverBudget(Exception):
    pass


class Jobs:
    def __init__(self, path: str, clock: Callable[[], float], lease: float = 60, max_attempts: int = 3) -> None:
        self.db = sqlite3.connect(path, isolation_level=None)
        self.db.executescript(SCHEMA)
        self.clock, self.lease, self.max_attempts = clock, lease, max_attempts

    def add(self, id: str, input: str) -> None:
        self.db.execute("INSERT INTO jobs (id, input) VALUES (?, ?) ON CONFLICT DO NOTHING", (id, input))

    def status(self, id: str) -> tuple[str, str]:
        return self.db.execute("SELECT status, note FROM jobs WHERE id = ?", (id,)).fetchone()

    def claim(self) -> tuple[str, str] | None:
        """Take one free job. A single statement, so two workers can't get the same one."""
        now = self.clock()
        return self.db.execute(
            "UPDATE jobs SET status = 'running', lease_until = ?, attempts = attempts + 1 WHERE id = ("
            " SELECT id FROM jobs WHERE attempts < ? AND"
            " (status = 'waiting' OR (status = 'running' AND lease_until < ?)) LIMIT 1)"
            " RETURNING id, input",
            (now + self.lease, self.max_attempts, now),
        ).fetchone()

    def step(self, job: str, name: str, work: Callable[[str], tuple[Any, float]], budget: float) -> Any:
        """Do a step once. After a crash, the saved result is used."""
        saved = self.db.execute("SELECT result FROM steps WHERE job = ? AND name = ?", (job, name)).fetchone()
        if saved:
            return json.loads(saved[0])
        if self.db.execute("SELECT cost FROM jobs WHERE id = ?", (job,)).fetchone()[0] >= budget:
            raise OverBudget
        result, cost = work(f"{job}:{name}")                # this key makes writing safe to repeat
        self.db.execute("BEGIN")
        self.db.execute("INSERT INTO steps VALUES (?, ?, ?)", (job, name, json.dumps(result)))
        self.db.execute(
            "UPDATE jobs SET cost = cost + ?, lease_until = ? WHERE id = ?", (cost, self.clock() + self.lease, job)
        )
        self.db.execute("COMMIT")
        return result

    def work_once(self, run: Callable[["Jobs", str, str], None]) -> bool:
        claimed = self.claim()
        if claimed is None:
            return False
        job, input = claimed
        try:
            run(self, job, input)
            status, note = "done", ""
        except OverBudget:
            status, note = "stopped", "budget used up"
        except Exception as error:
            left = self.db.execute("SELECT attempts FROM jobs WHERE id = ?", (job,)).fetchone()[0]
            status = "waiting" if left < self.max_attempts else "failed"
            note = type(error).__name__
        self.db.execute("UPDATE jobs SET status = ?, note = ? WHERE id = ?", (status, note, job))
        return True
```

```python title="test_jobs.py" test
import pytest

from jobs import Jobs


class PowerCut(BaseException):
    """Like a real crash: no 'except Exception' gets to clean up."""


@pytest.fixture
def world():
    class World:
        now = 0.0
        calls: list[str] = []
        sent: dict[str, str] = {}

    world = World()
    world.calls, world.sent = [], {}
    world.jobs = Jobs(":memory:", clock=lambda: world.now)
    return world


def make_agent(world, crash_after_sending=False, cost=0.1, budget=1.0):
    def run(jobs, job, input):
        def research(key):
            world.calls.append("research")
            return f"facts about {input}", cost

        def send(key):
            world.calls.append("send")
            world.sent.setdefault(key, "report")             # the mail service ignores a key it knows
            if crash_after_sending:
                raise PowerCut
            return "sent", cost

        jobs.step(job, "research", research, budget)
        jobs.step(job, "send", send, budget)

    return run


def test_a_crash_at_the_worst_moment_does_no_damage(world):
    world.jobs.add("j1", "ferries")
    with pytest.raises(PowerCut):
        world.jobs.work_once(make_agent(world, crash_after_sending=True))

    assert world.jobs.work_once(make_agent(world)) is False       # the lease is still valid
    world.now = 61
    assert world.jobs.work_once(make_agent(world)) is True
    assert world.jobs.status("j1") == ("done", "")
    assert world.calls == ["research", "send", "send"]            # research wasn't repeated
    assert len(world.sent) == 1                                   # and only one report went out


def test_two_workers_never_get_the_same_job(world):
    world.jobs.add("j1", "a")
    assert world.jobs.claim() == ("j1", "a")
    assert world.jobs.claim() is None


def test_the_budget_stops_the_run(world):
    world.jobs.add("j1", "a")
    world.jobs.work_once(make_agent(world, cost=5, budget=1))
    assert world.jobs.status("j1") == ("stopped", "budget used up")
    assert world.calls == ["research"]


def test_a_job_that_always_fails_is_given_up(world):
    def broken(jobs, job, input):
        raise ConnectionError

    world.jobs.add("j1", "a")
    while world.jobs.work_once(broken):
        pass
    assert world.jobs.status("j1") == ("failed", "ConnectionError")


def test_adding_a_job_twice_is_harmless(world):
    world.jobs.add("j1", "a")
    world.jobs.add("j1", "a")
    assert world.jobs.claim() and world.jobs.claim() is None
```

Look closely at the first test. The report was sent, and then the power failed **before** that could be saved. On the second attempt, the program can't know that. It sends again, with the same key, and the mail service recognises it. Saving steps and [safe repetition](chapter:tool-calling) only work **together**.

In this example, the steps are named in advance. If a model chooses them, number the steps and save its decisions too. Otherwise it may decide differently after a restart.

You don't have to build this yourself for a large system. [Temporal](https://docs.temporal.io/) and similar workflow engines do it, and so do some [frameworks](chapter:frameworks). But now you know what you'd be buying, and what to test. For a small system, a table in PostgreSQL goes a long way.

## Waiting for people

An approval can take two days. Don't keep a process waiting for it. Save the state, set the job to “waiting for approval” and end. When the answer arrives, it becomes a new job that continues from there. Let approvals expire.

## Retries, at one level only

Say the SDK tries three times, your step three times and the job three times. That's up to 27 calls for one error. Choose a level for each kind of problem:

- brief network errors and status 429: in the SDK, with growing pauses
- a crashed worker: at the level of the job
- wrong arguments: not at all, or back to the model

If a provider is down for longer, stop taking new jobs for a while, and tell users. That's better than thousands of attempts.

## Limits on cost

Agents can use a lot of money in a short time, through a loop, a bug or a malicious user. Set limits on four levels: **per run**, as above, **per user and day**, **for the whole system per day**, and a limit **with the provider** as a last resort. Decide beforehand what happens at each one: stop, wait or ask somebody.

After that, look at the cost per *completed* job, and not per call.

## What to watch

A few numbers that somebody really looks at are better than fifty that nobody does:

| Number | What it tells you |
|---|---|
| Completed jobs, in % | Does it work at all? |
| Time until done, median and slowest 5% | Are people waiting too long? |
| Cost per completed job | Is it still worth it? |
| Handed over to people, in % | Suddenly more? Suddenly **fewer**? Both are suspicious |
| Age of the oldest waiting job | Are there enough workers? |

Set an alert only if somebody has to do something. And take regular samples of real runs through your [evaluation](chapter:evaluation-guardrails). Technical numbers don't show that the answers have got worse.

## Releasing changes

A change to a prompt is a release. Put prompts, model name and tool descriptions under version control, and note the version with each job. Run the evaluation. Then send 5% of jobs to the new version, compare, and increase. Let running jobs finish with their old version, or a saved step may no longer fit.

## Scaling

The limit is rarely your own server. Workers mostly wait for the model. You'll hit the **provider's rate limits** first, and then those of the systems behind your tools. So limit how many jobs run at the same time, for each user as well, so that one large customer doesn't block everyone else.

## Security in operation

- Each worker has only the rights that its jobs need.
- Secrets come from a secret store. They never appear in prompts, logs or saved steps.
- Generated code runs isolated, without network access unless it's needed.
- Saved steps and traces contain personal data. They need access rules and a date for deletion.

## A plan for bad days

Write it before you need it:

1. **Stop.** One switch that lets no new runs start, and another that blocks all writing tools. Test both.
2. **Look.** Which jobs are affected? Search by version, tool and time.
3. **Repair.** What has to be undone, and who has to be told?
4. **Learn.** Add the case to the golden set, and fix the cause in code.

Typical incidents: a provider is down, a model was changed or retired, a tool returns something new, or an attack was successful. Go through each one once as an exercise.

## Common mistakes

- **Everything in one web request.** It works until the first timeout.
- **Progress only in memory.** Every release then destroys running jobs.
- **Only testing the crash between steps.** Test the one *during* a step too.
- **Autoscaling without a budget.** Then the cost scales as well.

## Summary

- The API takes the job, and workers carry it out.
- Save every step, and give each writing action a fixed key.
- A lease makes sure that a crashed worker's job isn't lost.
- Limit cost at several levels, and watch a few numbers that matter.
- Have an off switch, and know that it works.

## References

- [Temporal documentation](https://docs.temporal.io/), on durable execution
- [Persistence in LangGraph](https://docs.langchain.com/oss/python/langgraph/persistence)
- [12-Factor Agents](https://github.com/humanlayer/12-factor-agents), especially on state, pausing and resuming
- [Google's SRE book: handling overload](https://sre.google/sre-book/handling-overload/)
