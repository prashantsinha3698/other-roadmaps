---
title: CLAUDE.md, rules, Skills, hooks and plugins
article: "CLAUDE.md vs Skills vs Hooks vs Plugins: Understanding Claude Code"
description: Five ways to teach Claude Code about your project, which one fits which need, and three Skills you can build this week.
phase: 3
level: intermediate
minutes: 360
requires: [claude-code]
why: You've probably explained the same things to Claude Code several times by now. This chapter shows where to write each of them down, so that the whole team benefits.
objectives:
  - "Tell an instruction from an enforced rule, and choose correctly"
  - "Write a short CLAUDE.md that earns its place"
  - "Build a Skill that loads only when it's needed"
  - "Write and test a hook that blocks a bad action"
outcome: Your project has a short CLAUDE.md, one useful Skill and one tested hook, all in version control.
topics: [CLAUDE.md, Project instructions, User instructions, Rules, Agent Skills, SKILL.md, Progressive disclosure, Skill activation, Hooks, Plugins, Custom commands, Reusable workflows, Sharing standards]
related:
  - { to: "project:skill-pack", why: "Build three Skills and share them as a plugin." }
  - { to: "chapter:agentic-ai/skills-memory-subagents", why: "Skills are an open format. See how they fit other agents." }
versions: Claude Code 2.1.347
checked: 2026-12-15
exercise:
  title: Teach it your project
  goal: "Move what you keep repeating into the right place, and prove that each piece works."
  steps:
    - "Look through your last few sessions for things you had to say twice."
    - "Sort each one: a fact, a procedure, or a rule without exceptions."
    - "Write the facts in `CLAUDE.md`, in under 60 lines."
    - "Turn one procedure into a Skill. Test that it starts when it should, and stays quiet when it shouldn't."
    - "Turn one rule into a hook, and test the hook on its own from the command line."
  expected: "A new session gets the facts right without being told, uses the Skill for a matching request, and can't break the rule."
  hints:
    - "`/context all` shows which instruction files were loaded."
    - "If the Skill never starts, rewrite its description with the words that people really type."
  checklist:
    - "Each line in CLAUDE.md is something that can't be learned from the code"
    - "I tested the Skill with three requests that should start it and two that shouldn't"
    - "The hook has a test for what it blocks and for what it allows"
    - "Everything is committed, with no secrets in it"
  challenge: "Remove half of your CLAUDE.md. Does anything get worse? Keep only the lines that you missed."
---

Claude Code has several places for instructions, and the names don't explain themselves. One question sorts most of it out: **does this need to be true every time, or is it guidance?**

## Guidance or guarantee

Anything that the model *reads* is guidance: your prompt, CLAUDE.md, a rule file, a Skill. It'll nearly always follow them. Anything that the program *runs* is a guarantee: hooks and permission rules.

| You have | Put it in | When it loads | Enforced? |
|---|---|---|---|
| A fact for every session | `CLAUDE.md` | Always | No |
| A convention for some files | `.claude/rules/` with `paths` | When it touches those files | No |
| A procedure | A Skill | When a request matches, or you type its name | No |
| Something that must always, or never, happen | A hook or a deny rule | At a fixed moment | **Yes** |
| A set of these to share | A plugin | When installed | As above |
| Access to an outside system | An MCP server | While connected | Not applicable |

```flow TB "Where does this belong?"
q[Something to teach it] -> m[Must it hold every time?]
m -> hook*[Hook or deny rule]: yes
m -> every[Needed in every session?]: no
every -> cm+[CLAUDE.md]: yes
every -> files[Only for some files?]: no
files -> rule[Rule with paths]: yes
files -> skill+[Skill]: no, it's a task
```

If you keep adding capital letters to a line in CLAUDE.md, and it still gets missed now and then, that line wants to be a hook.

## CLAUDE.md: facts it can't find out

It's a plain Markdown file that's read at the start of each session. There can be several:

- `~/.claude/CLAUDE.md`: your own preferences, for all projects
- `CLAUDE.md` in the project: shared with the team through Git
- `CLAUDE.local.md`: your own notes for this project. Add it to `.gitignore`

They're combined, not replaced. If two of them disagree, the result is unpredictable, so keep them consistent. Claude Code can also read an `AGENTS.md`, a file name that several other coding tools use.

```markdown title="CLAUDE.md"
# Payments service

## Commands
- `make test-fast` skips the slow database tests. Use it while working.
- `make test` before every commit. It needs Docker.

## Things you can't see from the code
- Amounts are integers in paise. Never use floats for money.
- `legacy/` is still used by the March tax report. Don't delete code there.
- The staging database resets every night at 02:00 UTC.

## Conventions
- New endpoints need a test for another customer's data.
```

Notice what's missing: the folder structure, the framework, "write clean code". It can read the first two for itself, and the third means nothing. Anthropic suggests fewer than 200 lines, because longer files are followed less reliably, and you pay for them in every session.

`/init` writes a first draft. Cut it down afterwards.

### Rules for part of the code

For a convention that only matters in one area, use a rule file. It loads only when Claude works with a matching file:

```markdown title=".claude/rules/migrations.md"
---
paths:
  - "migrations/**/*.py"
---

- Never edit a migration that's already on main. Add a new one.
- Add new columns as nullable first. See docs/zero-downtime.md.
```

## Skills: procedures that load when needed

A Skill is a folder with a `SKILL.md` file. At the start, Claude sees only its name and description. It reads the rest when a request matches. That's called **progressive disclosure**, and it means you can have thirty Skills without filling the context.

1. **Always loaded:** the name and description.
2. **Loaded when used:** the body of `SKILL.md`.
3. **Loaded if needed:** other files in the folder, and scripts that it can run without reading them.

```markdown title=".claude/skills/python-review/SKILL.md"
---
name: python-review
description: Reviews Python changes for bugs, unsafe input handling and missing tests. Use when the user asks for a review of Python code, a diff or a pull request. Not for formatting or style.
allowed-tools: Read, Grep, Glob, Bash(git diff *)
---

# Python review

1. Run `git diff main...HEAD -- '*.py'`. If it's empty, ask what to review.
2. For every changed function, read the code that calls it.
3. Look for, in this order:
   - Wrong results: boundaries, `None`, time zones, floats used for money
   - Input from outside that reaches SQL, a shell or a file path
   - Exceptions that are caught and ignored
   - Behaviour that changed without a test
4. For database code, read [database.md](database.md) first.

## Report
Most serious first, at most seven. For each: file and line, an input that makes it
fail, and a fix. If you find nothing serious, say so in one sentence. Don't fill up
the list with style comments.
```

**The description decides everything.** It's what the model sees when it chooses. Say what it does, when to use it, in the words that people type, and when *not* to use it. "Helps with Python" starts at the wrong times or not at all.

You can also start it yourself with `/python-review`. For something with consequences, such as a deploy, add `disable-model-invocation: true`, so that **only** you can.

> [!NOTE]
> Custom commands, the files in `.claude/commands/`, have been merged into Skills. Old ones still work. Use Skills for new ones.

Skills follow an [open format](https://agentskills.io) that other tools support too. Some fields, such as `allowed-tools`, may behave differently elsewhere.

### A Skill for Salesforce work

The same structure works for a platform with its own traps. Here's the core of one:

```markdown title=".claude/skills/salesforce-dev/SKILL.md"
---
name: salesforce-dev
description: Writes and reviews Apex, triggers and Lightning Web Components. Use for .cls, .trigger and lwc files, SOQL, governor limits or Salesforce deployments.
---

# Salesforce development

Before writing code, look for an existing trigger handler or service class. One trigger per object.

Rules that cause production failures when they're missed:
- No SOQL or DML inside a loop. Collect ids, then query once.
- Code must work for 200 records in one transaction.
- Enforce access: `WITH USER_MODE` in queries, and `with sharing` unless there's a written reason.
- No hard-coded record ids.

Tests: cover one record, 200 records, and a user without access. Check results, not only coverage.

Deploy only to the scratch org or sandbox that the user names. Never deploy to production.
```

The last line is guidance. If a production deploy would be a disaster, add a hook or keep that login off the machine.

## Hooks: code that always runs

A hook is a command that Claude Code runs at a fixed moment: before a tool is used, after an edit, or when it wants to stop. The model can't skip it.

This one blocks edits to protected files. It gets details of the tool call as JSON on standard input. Exit code 2 means "block", and what it writes to standard error goes back to Claude as the reason:

```python title="protect_files.py" check
import json
import sys
from pathlib import PurePath

PROTECTED_NAMES = {".env", "uv.lock"}
PROTECTED_FOLDERS = {"generated", ".git"}


def reason_to_block(file_path: str) -> str | None:
    path = PurePath(file_path.replace("\\", "/"))
    if path.name in PROTECTED_NAMES or path.name.startswith(".env."):
        return f"{path.name} is protected. Ask the user to change it."
    if hit := PROTECTED_FOLDERS.intersection(path.parts):
        return f"Files in {sorted(hit)[0]}/ are generated. Change the source and run `make generate`."
    return None


def main() -> int:
    try:
        file_path = json.load(sys.stdin)["tool_input"].get("file_path", "")
    except (ValueError, KeyError, AttributeError):
        print("protect_files: couldn't read the hook input", file=sys.stderr)
        return 2                                  # if unsure, block
    if reason := reason_to_block(file_path):
        print(reason, file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main())
```

Register it in `.claude/settings.json`:

```json title="settings.json"
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Edit|Write",
        "hooks": [
          { "type": "command", "command": "python3 \"$CLAUDE_PROJECT_DIR\"/.claude/hooks/protect_files.py" }
        ]
      }
    ]
  }
}
```

A hook is code, so test it like code:

```python title="test_protect_files.py" test
import json
import subprocess
import sys

import pytest


def run(payload: str) -> subprocess.CompletedProcess[str]:
    return subprocess.run([sys.executable, "protect_files.py"], input=payload, capture_output=True, text=True)


def edit(path: str) -> str:
    return json.dumps({"tool_name": "Edit", "tool_input": {"file_path": path}})


@pytest.mark.parametrize("path", ["/app/.env", "/app/.env.local", "/app/src/generated/client.py", "C:\\app\\.env"])
def test_blocks_protected_files(path):
    result = run(edit(path))
    assert result.returncode == 2
    assert result.stderr


@pytest.mark.parametrize("path", ["/app/src/main.py", "/app/docs/environment.md"])
def test_allows_other_files(path):
    assert run(edit(path)).returncode == 0


def test_blocks_when_the_input_makes_no_sense():
    assert run("not json").returncode == 2
```

Two things to know. With most events, an exit code other than 0 and 2 **doesn't** block, so a hook that crashes lets the action through. That's why this one returns 2 when it can't read its input. And this hook watches the edit tools only. A shell command could still change the file, so add a deny rule or the sandbox if it really matters.

Other common uses: format a file after each edit (`PostToolUse`), or run the tests before it's allowed to stop (`Stop`).

## Plugins: sharing a setup

A plugin is a folder that bundles Skills, hooks, subagents and MCP servers, so that others can install all of it with one command and get updates. Make one when the same setup is useful in several repositories. For a single project, committing the files is simpler.

Remember that a plugin **runs code as you**. Read what's inside before you install one, as you would with any dependency. It also adds its descriptions to every session, so remove those you don't use.

## Keeping a team's standards in step

- Review changes to these files in pull requests, like code.
- Put company-wide procedures in one plugin, and project facts in each repository.
- Every few months, run `/doctor prompt-audit`. It looks for instructions that are out of date or contradict each other.

## Common mistakes

- **CLAUDE.md as a dumping ground.** At 600 lines, the important ones get lost.
- **A Skill for what it knows already.** It doesn't need to be taught what a unit test is. Write down what's unusual about *yours*.
- **Hooks for preferences.** Each one slows down every matching action. Save them for real rules.
- **Secrets in any of these files.** They're sent to the model, and usually committed.

## Summary

- The model reads guidance. The program enforces hooks and deny rules.
- CLAUDE.md is for facts that can't be found in the code. Keep it short.
- Skills are for procedures, and their description decides when they're used.
- Test hooks on their own, and make them block when unsure.

## References

- [How Claude remembers your project](https://code.claude.com/docs/en/memory), on CLAUDE.md and rules
- [Skills in Claude Code](https://code.claude.com/docs/en/skills) and the [Agent Skills standard](https://agentskills.io)
- [Hooks guide](https://code.claude.com/docs/en/hooks-guide) and [reference](https://code.claude.com/docs/en/hooks)
- [Plugins](https://code.claude.com/docs/en/plugins)
