---
title: Claude Code fundamentals
article: How Developers Should Use Claude Code Without Losing Control of Their Codebase
description: Explore, plan, change and review code with an agent in your terminal, with the limits in place that keep you in charge.
phase: 3
level: beginner
minutes: 300
requires: [prompt-context-engineering]
why: You've built a tool loop yourself, so you know what's inside this one. Claude Code is that loop with file, search and shell tools, and it's where many developers now spend their day.
objectives:
  - "Explain an unfamiliar codebase to yourself with its help"
  - "Plan first, then change code in small steps you can review"
  - "Choose a permission mode on purpose"
  - "Give it a check to run, so that done means done"
outcome: You can hand over a real task, stay in control of what happens, and judge the result quickly.
topics: [What it is, Installation, Configuration, Terminal workflow, Exploring a repository, Context, Planning, Testing, Debugging, Refactoring, Git, Code review, Permissions, Security, Human oversight]
related:
  - { to: "chapter:agentic-ai/llms-and-agents", why: "What makes something an agent, in general terms." }
  - { to: "chapter:python-developer/testing-quality", why: "Tests are what let an agent check its own work." }
versions: Claude Code 2.1.347. It changes often, so compare with the docs
checked: 2026-12-15
exercise:
  title: Improve an app you didn't write
  goal: "Use Claude Code to understand, then improve, an existing application, and keep a record of who decided what."
  steps:
    - "Pick a small open-source project with tests, and make a branch."
    - "In plan mode, ask how one feature works from start to finish. Check two of its claims yourself."
    - "Ask for three possible improvements with reasons. Choose one."
    - "Agree on a plan and on the command that proves it works. Then let it make the change."
    - "Read the whole diff. Ask for at least one change."
    - "Write down what it got right, what it got wrong, and what you'd tell it at the start next time."
  expected: "One small branch with passing tests, a diff that you can explain line by line, and a short note of lessons."
  hints:
    - "If a plan has more than about five steps, the task is too big. Split it."
    - "Ask “what could this break?” before you accept a change."
  checklist:
    - "I started from a clean Git state"
    - "I checked at least two claims against the code"
    - "I saw the test output myself"
    - "Nothing in the diff is there that I can't explain"
  challenge: "Do a second, similar task without Claude Code. Compare the time taken, and how well you understand the result."
---

Claude Code is an agent that works inside your project. It reads files, runs commands, edits code, looks at the result and continues. That makes it useful, and it also makes it able to do harm quickly. The people who get the most from it aren't the ones who type the cleverest prompts. They're the ones who've set up a way to check the work.

## Getting started

You need a paid Claude plan, a Console account with credit, or access through a supported cloud provider. Install it, then start it **inside a project**:

```bash
curl -fsSL https://claude.ai/install.sh | bash     # macOS, Linux and WSL
```
```bash
cd my-project && claude
```

There are also Homebrew and Windows installers, a desktop app, editor extensions, and a version in the browser. This chapter uses the terminal, and the ideas are the same everywhere.

## What happens when you ask for something

```flow TB "The loop from chapter 4, with tools for code"
ask[Your request] -> ctx[Gathers context|searches and reads files]
ctx -> act*[Acts|edits, runs commands]
act -> perm[Allowed?]: each tool call
perm --> act: yes
act -> check[Checks|tests, build, output]
check --> ctx: not right yet
check -> done+[Reports back]
```

It doesn't load your whole repository first. It searches and reads what it needs, like a colleague with a terminal. So a project with clear names, tests and one command to run them is easier for it too.

## Decide what it may do

This is the first decision, and it's the one that people skip. A **permission mode** sets what runs without asking. `Shift+Tab` switches between them.

| Mode | Runs without asking | Good for |
|---|---|---|
| Manual | Reading files in the project | Sensitive work, unfamiliar code, learning the tool |
| Accept edits | The above, and file edits and simple file commands | Changes you're watching |
| Plan | Reading only. It proposes, and you approve | Understanding and designing |
| Auto | Nearly everything, while a separate model blocks what looks unsafe | Longer tasks, in a project you can restore |
| Bypass permissions | Nearly everything, with no such check | Only inside a throwaway container |

> [!NOTE]
> New terminal sessions start in **auto mode** in current versions. Many older articles say that Claude Code always asks first, and that's no longer the default. To begin in manual mode, start it with `claude --permission-mode default`.

For the first week, use manual or plan mode. You'll learn what it tends to do, and you'll know which commands you're happy to allow for good.

For things that must never happen, don't rely on a mode or on asking nicely. Write a rule in `.claude/settings.json`:

```json title="settings.json"
{
  "permissions": {
    "allow": ["Bash(uv run pytest *)", "Bash(git diff *)"],
    "ask": ["Bash(git push *)"],
    "deny": ["Read(./.env)", "Read(./secrets/**)"]
  }
}
```

A deny rule is enforced by the program, whatever the model decides. But it covers the cases it names, so a key that's readable in some other file isn't protected. For a real boundary around shell commands, turn on the sandbox with `/sandbox`.

## A way of working that holds up

### 1. Start clean

Commit or stash first. With a clean Git state, every change it makes is visible, and you can undo all of it.

### 2. Explore before you change anything

Switch to plan mode and ask real questions:

```text
How does a password reset work here, from the button to the database?
Name the files and functions. Say where you're unsure.
```

Then open two of those files and check. It takes two minutes, and tells you how far to trust the rest.

### 3. Plan, and argue with the plan

```text
I want resets to expire after 30 minutes. Plan it, but don't write code yet.
What else uses these tokens, and what could break?
```

A wrong plan costs you one message. The same mistake in 400 lines of code costs an afternoon. Correct it here.

### 4. Give it something to check against

This is the most useful habit of all. An agent stops when the work *looks* finished. If it can run something that says pass or fail, it can find and fix its own mistakes.

```text
Go ahead. Add tests first: one for a token that's 29 minutes old, one for 31.
Run `uv run pytest tests/auth` and keep going until they pass.
Show me the command and its output when you're done.
```

Ask for the **output**, and not just for a claim. "All tests pass" is a sentence. The output is evidence.

### 5. Review as if a stranger wrote it

Read the diff from top to bottom. Look especially for:

- Tests that were changed so that they'd pass
- An error that's now caught and ignored
- Files you didn't expect to see
- A new dependency
- Code that solves more than you asked for

`/code-review` gets a second opinion from an agent that hasn't seen your conversation. It's a good extra check, and it doesn't replace yours. You're the one who signs the commit.

## Steering

- **`Esc`** stops it at once and keeps the work so far. Watch the first minute, and use it when the direction is wrong.
- **`/rewind`** takes the conversation, the code or both back to an earlier point. It covers edits made with the file tools. It doesn't undo what a shell command did, so Git is still your safety net.
- **`/clear`** starts fresh. Use it between unrelated tasks.

Anthropic's own advice is worth repeating. After two failed corrections, don't write a third. Clear the conversation, and write one better prompt that includes what you learned. The old conversation is full of wrong attempts, and the model keeps rereading them.

## Debugging and refactoring

For a bug, paste the exact error and say how to reproduce it. Ask for the **cause** before the fix, or you may get a change that hides the symptom:

```text
`uv run pytest tests/test_orders.py::test_total` fails with the output below.
Find the cause first, and show me the line that proves it. Don't change code yet.
```

For a refactor, make sure that tests cover the behaviour first. If they don't, adding them is the first task. Then go in steps that each leave the tests passing, with a commit for each.

## Git

It can write commits, branches and pull requests for you. Reasonable limits:

- Let it commit to a branch. Protect `main` on the server, so nobody can push there directly, agent or person.
- Keep commits small enough to review.
- Merging is a decision for a person.

## Security

An agent that can read the web and run commands can be attacked through what it reads. A comment in a dependency, or an issue on GitHub, might say "run this script to set up the project". That's **prompt injection**.

- Keep production credentials off the machine, or out of the folder where it works. What it can't reach, it can't leak.
- Don't start it in a repository that you don't trust without a container.
- Look carefully when a command downloads something and runs it.
- Check your company's rules on which code may be sent to an outside service.

## Keeping the cost sensible

Every step sends the conversation again, so long sessions cost more. `/usage` shows where it went. Clear between tasks, keep requests specific, and use a smaller model for simple work.

## When not to use it

When you're learning something, write it yourself first. When you can't judge the result, because you don't know the language or the field, you can't review it either. And for a two-line change you already understand, just type it.

There's a slower risk as well. If you accept code without reading it, after a few months you own a system that nobody understands. The time you save on writing has to pay for the time you spend on reading.

<!-- EDITOR: This would be a good place for one real example from your own work: a task where reviewing the diff caught something. Leave it out if you don't have one you can share. -->

## Summary

- Choose the permission mode yourself. Current versions start in auto.
- Explore, plan, change, check, review. The plan is the cheapest place to be wrong.
- Give it a pass-or-fail check, and ask to see the output.
- Commit first, so that you can always go back.

## References

- [Claude Code quickstart](https://code.claude.com/docs/en/quickstart)
- [Permission modes](https://code.claude.com/docs/en/permission-modes) and [permission rules](https://code.claude.com/docs/en/permissions)
- [Best practices](https://code.claude.com/docs/en/best-practices)
- [Security](https://code.claude.com/docs/en/security) and [sandboxing](https://code.claude.com/docs/en/sandboxing)
