---
title: Choosing the right agent architecture
description: "Flowcharts, trade-off tables, cost and security questions, and six cases where an agent is the wrong answer."
checked: 2026-12-15
---

Use this page when you have a real task in front of you. It doesn't replace the chapters. It helps you to ask the right questions in a useful order, and to write down the answer.

## First: does it need a model at all?

```flow TB "Stop at the first answer that fits"
a[Can rules describe it|completely?] -> code+[Ordinary code]: yes
a -> b[One input,|one output?]: no
b -> call+[One model call]: yes
b -> c[Are the steps|always the same?]: no
c -> wf+[Workflow]: yes
c -> d[Can a result be checked|and undone?]: no
d -> ag*[One agent|with limits]: yes
d -> hum~[A person decides,|AI prepares]: no
```

It's fine to end up at the top. A solution without a model is cheaper, faster and always gives the same result.

## Second: which pattern?

| Your situation | Start with | Move on to | When |
|---|---|---|---|
| Fixed steps | Chain with checks | Parallel steps | Waiting is the problem |
| Clearly different requests | Router | A workflow behind each path | One path needs more |
| Quality can be checked | Generate and check | A stronger check | It still fails too often |
| The path is unknown | One agent | Plan, then execute | It loses sight of the goal, or a person should agree first |
| Far too much to read | One agent with subagents | Supervisor and workers | The parts are independent |

The [patterns chapter](chapter:agent-patterns) describes each one with its typical failure.

## Third: one agent or several?

```flow TB "Several only for a reason"
a[Does one agent with|good tools manage it?] -> one+[One agent]: yes
a -> b[Why not?]: no
b -> c[Too much to read] -> sub[Subagents that|return summaries]
b -> d[Different rights|needed] -> sep[Separate agents,|checked hand-over]
b -> e[Wrong tool chosen] -> fix*[Fewer, clearer tools.|Still one agent]
```

The last branch is the most common one. Many teams build a second agent to solve a problem with tool descriptions.

## What you trade

| | One call | Workflow | One agent | Several agents |
|---|---|---|---|---|
| Handles the unexpected | Little | Little | Well | Well |
| Same result each time | Mostly | Mostly | Less | Least |
| Testing | Easy | Easy, step by step | Harder, many runs | Hardest |
| Finding a mistake | Easy | Easy | Needs traces | Needs traces across agents |
| Response time | Seconds | Seconds | Often minutes | Minutes |
| Cost | Lowest | Low and predictable | Varies a lot | Highest |

## What it will cost

Estimate it before you build. For an agent, the context is sent again with each step, so cost grows faster than the number of steps:

```python title="estimate.py" run
def run_cost(steps: int, start: int, added: int, output: int, price_in: float, price_out: float) -> float:
    """Tokens at the start, tokens added per step, output per step, prices per million. No caching."""
    total_in = sum(start + step * added for step in range(steps))
    return (total_in * price_in + steps * output * price_out) / 1_000_000


# example prices of 2 and 10 per million tokens. Put in your provider's current ones
for steps in (1, 5, 10, 20):
    print(f"{steps:>2} steps: {run_cost(steps, 4_000, 1_500, 400, 2, 10):.3f}")
```
```text
 1 steps: 0.012
 5 steps: 0.090
10 steps: 0.255
20 steps: 0.810
```

Twenty steps cost far more than twenty times one step. So short runs and small tool results save the most. Prompt caching can reduce the input part a lot, so measure with it as well.

Then do the calculation that really matters:

> cost for each *useful* result = (all runs, including failed ones + time for checking) ÷ useful results

The time that people spend checking is often the largest item. If an agent's work takes as long to check as to do, it saves nothing.

## Security questions

Answer these before the first version, and not before the release:

1. **What can it read, and whose rights does it use?** The user's own are best.
2. **Which texts come from strangers?** Email, web pages, tickets and uploaded files all count.
3. **How could data get out?** Messages, web requests, links and images.
4. **Do all three come together?** Then change the design. See [the dangerous combination](chapter:evaluation-guardrails).
5. **What can't be undone?** A person has to approve that.
6. **What's the worst thing that could happen in one night, unattended?** Set the limits accordingly.
7. **How do you stop it?** Name the person and the switch.

## When not to use an agent

- **Calculating wages or tax.** The rules are fixed, and mistakes are expensive. Use code.
- **Sorting incoming email into five folders.** That's one call with a fixed list of answers.
- **Nightly reports with the same structure.** It's a workflow: query, calculate, let a model write the text.
- **Final decisions about people**, such as job applications, loans or benefits. AI can prepare documents. Many places have legal rules about this, so check them.
- **Anything that nobody will check.** You wouldn't find out about mistakes.
- **A process that nobody understands.** An agent doesn't put it in order. Describe it first. Often it gets simpler, and then code is enough.

## Four worked examples

**Answering support email.** *The kinds of request are known, and the answers come from documents.* → A router, a search and a draft for each path. A person sends it. Later, simple cases can go out automatically, if the numbers support that.

**Finding the cause of a failed build.** *Every case is different, a test shows the result, and Git can undo it.* → One agent in an isolated environment, with a limit on steps. It opens a pull request, and a person merges.

**Market overview of 30 companies.** *A lot to read, independent parts.* → A supervisor with several researchers and a shared budget, then one that writes. Each statement has a source.

**Updating the CRM after a call.** *Fixed fields, but free text as input.* → One call that extracts the fields into a fixed structure. Code validates them. The user sees old and new values, and confirms. No agent needed.

## Write it down

Copy this, and fill it in. Half a page is enough.

```text title="Architecture decision"
Task:            what, for whom, how often
Chosen:          code / one call / workflow / one agent / several
Why not simpler: what didn't work, with numbers
Why not more:    what wouldn't get better
Reads:           data, and with whose rights
Writes:          what, and who approves it
Limits:          steps, time, cost per run and per day
Measured by:     golden set, target, date of the last run
Change my mind:  the number or event that would reopen this decision
```

The second-last and the last line are the ones that people skip. They're also the ones you'll need in six months.
