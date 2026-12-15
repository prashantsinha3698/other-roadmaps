---
title: Subagents and parallel development
article: How to Use Claude Code Subagents for Real Software Development
description: When a second agent helps and when it only costs more, how to hand over a task, and a workflow that researches, builds, tests and reviews.
phase: 3
level: intermediate
minutes: 300
requires: [claude-code, claude-md-skills-hooks]
why: One agent with one conversation handles most tasks. This chapter covers the rest, where work can run side by side or where you want an opinion that isn't influenced by the author.
objectives:
  - "Decide whether a task deserves a subagent"
  - "Write a hand-over that works without your conversation"
  - "Limit what each agent may do"
  - "Run agents in parallel without them overwriting each other"
outcome: You have a small set of subagents that you use because they help, and you know what they cost.
topics: [Subagents, Separate context, Delegation, Research agents, Coding agents, Testing agents, Review agents, Parallel work, Coordination, Permissions, Failure handling]
related:
  - { to: "chapter:agentic-ai/multi-agent-systems", why: "The same patterns, whatever framework you use." }
  - { to: "chapter:agent-sdk", why: "Start subagents from your own program." }
versions: Claude Code 2.1.347
checked: 2026-12-15
exercise:
  title: Research, build, test, review
  goal: "Build one feature with four separate roles, and measure whether it was worth it."
  steps:
    - "Write three agent files: a researcher that only reads, a tester that can run tests, and a reviewer that only reads."
    - "Pick a feature you could finish in about two hours. Write a half-page spec with clear acceptance criteria."
    - "Have the researcher report which files are involved and what could break."
    - "Build it in the main session, from that report and the spec."
    - "Have the tester and the reviewer work at the same time. Give them the spec, not your reasoning."
    - "Fix what they found. Note the cost of each role from `/usage`."
  expected: "A finished feature, a review that names specific lines, and a table of what each role found and cost."
  hints:
    - "If the reviewer only says nice things, tell it to look for a failing input for each requirement."
    - "If a hand-over is longer than a page, the task is too big."
  checklist:
    - "The researcher and the reviewer can't edit files, because of their tools and not only their instructions"
    - "Each hand-over can be understood without the conversation"
    - "I checked the reviewer's findings before acting on them"
    - "I know which role I'd leave out next time"
  challenge: "Do a similar feature in a single session, then compare cost, time and the bugs that are found later."
---

A subagent is a helper with its own conversation. It gets a task, works on its own, and sends back a short report. The main session never sees the forty files it read on the way.

That's appealing, and it's easy to overdo. So begin with what it's good for.

## Three good reasons

1. **Work that's independent.** Three unrelated modules can be searched at the same time.
2. **Noise.** A test run with 3,000 lines of output, or a search through the whole repository, where you need only the conclusion.
3. **A fresh pair of eyes.** A reviewer that hasn't heard your reasoning doesn't share your assumptions.

And one poor reason: hoping for a *smarter* answer. It's usually the same model with less background. Anthropic's documentation says so plainly. You get parallel work or independence, not more intelligence.

Each subagent also pays to learn what your main session knows already. For a small task, that makes it slower and more expensive.

## What comes with the box

Claude Code has several built in, and uses them on its own. **Explore** searches and reads without editing. **Plan** designs an approach. A **general-purpose** one can do anything the main session can. You don't have to ask for them. Define your own when you keep giving the same brief.

## Write your own

It's a Markdown file in `.claude/agents/`:

```markdown title=".claude/agents/reviewer.md"
---
name: reviewer
description: Checks finished changes against the spec they were built from. Use after a feature is implemented and before opening a pull request.
tools: Read, Grep, Glob
---

You're reviewing code that someone else wrote. You'll get a spec and a list of changed files.

For each requirement in the spec, find the code that does it and the test that proves it.
Then try to find an input that breaks it.

Report:
- Requirements that are missing or only partly done
- Bugs, each with a file, a line and an input that fails
- Tests that would still pass if the code were wrong

Leave out style. If everything holds, say which requirements you checked and stop.
```

The important line is `tools`. This agent **can't** edit, because it doesn't have the tool. That's much stronger than "please don't change anything" in the instructions.

```markdown title=".claude/agents/researcher.md"
---
name: researcher
description: Finds out how something works in this codebase and reports the relevant files. Use before planning a change that touches unfamiliar code.
tools: Read, Grep, Glob
model: haiku
---

Answer the question you're given from the code, not from what's usual in other projects.

Report in under 300 words:
- The path through the code, as `file:line`
- What else depends on it
- What you couldn't find out

Quote code only where the exact wording matters.
```

It uses a smaller model, because finding things is simpler than designing them. And it has a length limit, because everything it returns goes into your main conversation.

## The hand-over is the hard part

A subagent doesn't know what you've discussed. This fails:

```text
Have an agent fix the bug we talked about.
```

This works:

```text
Use a subagent to find out why totals are wrong for orders with a voucher.

Reproduce: `uv run pytest tests/test_orders.py::test_voucher_total`
Expected 90.00, got 100.00. It started after commit 4be1f2c.
Look in src/orders/ and src/vouchers/. Don't change any code.
Report the cause with the line that proves it, and one suggested fix.
```

It has the goal, the starting point, the limits and the form of the answer. If you'd need to explain more to a colleague who just walked in, explain more here too.

## A workflow for one feature

```flow TB "One writer, several readers"
spec[Short spec|with acceptance criteria] -> res[Researcher|read-only]
res -> main*[Main session|plans and writes]
main -> test[Tester|runs, doesn't edit code]
main -> rev[Reviewer|read-only, sees the spec]
test --> main: failures
rev --> main: gaps
main -> you+[You review and merge]
```

**Only one agent writes.** That's the key to this design. Reading can be done side by side without risk. Writing can't, because two agents that each make sensible choices can produce code that doesn't fit together.

The tester and the reviewer get the **spec**, not a summary of what was built. If you tell them "I did X because of Y", they'll tend to agree with you.

### When you do want parallel writers

Split the work so that they never touch the same files, agree on the interface between the parts first, and give each its own copy of the repository. For a subagent, add `isolation: worktree` to its file. It then works in a temporary Git worktree, and you merge the result like any other branch.

If two pieces both need `models.py`, they aren't independent. Do that part first.

## Permissions

Give each role the least that it needs:

| Role | Tools | Why |
|---|---|---|
| Researcher | Read, Grep, Glob | Nothing to undo |
| Reviewer | Read, Grep, Glob | It should report, not fix |
| Tester | Read, Grep, Glob, Bash | Must run tests |
| Writer | All, in its own worktree | Its changes stay separate until you merge |

Be careful with `Bash`. A shell can do nearly anything, including editing files. Your permission rules apply to subagents too, so a deny rule in the project's settings covers them all.

## When one fails

They fail in quiet ways. The report sounds complete, but the agent gave up halfway, or answered a slightly different question.

- **Ask for evidence.** "List the files you read" or "include the command and its output" makes gaps visible.
- **Let it say no.** An explicit "report what you couldn't find out" gets you better answers than a demand for success.
- **Check before you build on it.** Open the line that it quotes. A wrong research report poisons everything after it.
- **Don't simply run it again.** Find out whether the brief was unclear, the task too big, or a tool missing.

## What about agent teams?

Claude Code also has **agent teams**: several full sessions that share a task list and send each other messages. At the time of checking they're experimental and off by default, and the documentation warns that they use significantly more tokens. They suit work where agents need to discuss things, such as testing rival explanations for a bug. For most features, the workflow above is enough.

## Common mistakes

- **A cast of characters.** Architect, senior developer, junior developer and manager don't improve anything by having job titles. Split by *what they may see and do*.
- **Passing everything along.** Full transcripts between agents lose the benefit of separate contexts.
- **Trusting agreement.** Three agents of the same model can share the same wrong idea. Passing tests are stronger evidence than three opinions.
- **Ten agents at once.** You still have to read what they produce. Your attention is the real limit.

## Is it worth it?

Look at `/usage`, which breaks down the cost by subagent. Keep the ones that find real problems or save real time. Many developers end up with two: one to explore and one to review.

## Summary

- Use a subagent for independent work, noisy work, or an independent opinion.
- Put the goal, starting point, limits and report format in the hand-over.
- One writer and many readers. Use worktrees if there must be more writers.
- Restrict tools, ask for evidence, and measure the cost.

## References

- [Create custom subagents](https://code.claude.com/docs/en/sub-agents)
- [Agent teams](https://code.claude.com/docs/en/agent-teams)
- [Best practices: know what subagents cost](https://code.claude.com/docs/en/best-practices)
- [How we built our multi-agent research system](https://www.anthropic.com/engineering/multi-agent-research-system), from Anthropic's engineering blog
