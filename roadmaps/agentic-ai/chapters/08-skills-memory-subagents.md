---
title: Agent skills, memory and subagents
article: "AI Agent Skills, Memory and Subagents: How They Work Together"
description: "Three ways to give an agent more than fits in its context: know-how on demand, facts that last, and helpers with a clean desk."
phase: 3
level: intermediate
minutes: 360
requires: [prompting-agents, tool-calling]
why: An agent's context is limited, and everything in it competes for attention. Skills, memory and subagents are three answers to the same question, which is what to keep out of it, and how to get it back.
objectives:
  - "Write a Skill that loads only when it's needed"
  - "Choose what an agent should remember, and for how long"
  - "Hand a task to a subagent with everything it needs"
  - "Decide which of the three solves a given problem"
outcome: Your agent has one Skill, a small memory with clear rules, and a subagent for noisy work, and you can justify each.
topics: [Agent Skills, SKILL.md, Reusable instructions, Progressive disclosure, Skill organisation, Short-term memory, Persistent memory, Retrieval-based memory, Subagents, Task delegation, Context isolation, Agent communication, Shared state]
related:
  - { to: "chapter:claude-developer/claude-md-skills-hooks", why: "Writing Skills for Claude Code, step by step." }
  - { to: "chapter:claude-developer/subagents", why: "Subagents in Claude Code." }
  - { to: "chapter:multi-agent-systems", why: "When helpers become a team." }
versions: Python 3.15, Agent Skills format
checked: 2026-12-15
exercise:
  title: One Skill, one memory, one helper
  goal: "Add each of the three to an agent, and measure whether it helped."
  steps:
    - "Take a task that you explain to your agent again and again. Turn it into a Skill with a SKILL.md and one reference file."
    - "Test five requests that should use it, and five that shouldn't."
    - "Add the memory from this chapter. Let the agent save two facts, then correct one of them."
    - "Give one noisy job, such as reading long logs, to a subagent that returns at most ten lines."
    - "Compare the size of the main context with and without the subagent."
  expected: "A table with the ten Skill tests, a memory that returns the corrected fact, and two context sizes."
  hints:
    - "If the Skill isn't used, improve its description first, and not its content."
    - "Write the subagent's task as if for somebody who has read none of your conversation."
  checklist:
    - "The Skill's description says what it does and when to use it"
    - "Every memory has a source and a date"
    - "I can view and delete what's been saved"
    - "The subagent's answer is short enough to be useful"
  challenge: "Let the agent propose a memory, but save it only after you've agreed. What does it want to save that you wouldn't?"
---

Imagine a desk. Everything that the agent should consider lies on it, and it's always too small. There are three ways to deal with that:

- **Skills** are manuals on a shelf. You take one down when you need it.
- **Memory** is a notebook that's still there tomorrow.
- **Subagents** are colleagues with their own desks. They bring you a conclusion, and not the pile of paper.

## Skills: know-how on demand

A Skill is a folder with a `SKILL.md` file. The format is an [open standard](https://agentskills.io) that many agent products support.

```text title="Folder"
release-notes/
├── SKILL.md              when and how
├── references/style.md   details, read only if needed
└── scripts/commits.py    exact work, done by code
```

```markdown title="SKILL.md"
---
name: release-notes
description: Writes release notes from merged pull requests in our house style. Use it when someone asks for release notes, a changelog or a summary of what shipped.
---

# Release notes

1. Run `scripts/commits.py <last tag>` to get the merged changes.
2. Group them: new, changed, fixed. Leave out internal work.
3. Write one sentence for each, from the user's point of view.
4. Read `references/style.md` before you write the final version.

If it isn't clear whether a change is visible to users, list it under "Please check".
```

It loads in three stages, which is called **progressive disclosure**:

```flow LR "Pay only for what's used"
a[Name and description|always in the context] -> b*[SKILL.md|if the task fits]
b -> c[References|if a step needs them]
b -> d+[Scripts|run, not read]
```

So fifty Skills cost fifty descriptions, and not fifty manuals. It also means that the **description decides everything**. If it doesn't contain the words that people use, the Skill stays on the shelf.

**Organise them** by task and not by department. One Skill, one kind of result. Leave out what the model knows anyway, and put in what it can't know: your rules, your exceptions, your examples. Whatever has to be exact belongs in a script.

> [!WARNING]
> A Skill from the internet is instructions plus code that run with your agent's rights. Read all of it before you install it, including the scripts.

## Memory: what lasts

| | Lives | Example | Typical storage |
|---|---|---|---|
| **Short-term** | During the run | “I've checked files A and B” | The context, a task list |
| **Persistent** | Across runs | “Customer prefers email” | Database, files |
| **Retrieval-based** | Across runs, searched when needed | 4,000 past support cases | Search index |

Persistent memory sounds tempting: just save everything. In practice, the problems come from saving too much:

- **Old facts.** “Uses plan Basic” was right in March.
- **Guesses saved as facts.** The agent assumed something once, and from then on it's true.
- **Poisoned entries.** Text from an email ends up in memory, and has an effect weeks later.
- **Private things** that nobody wanted to keep.

So a useful memory needs a few rules. Here they are in code: only known subjects, a source, a new fact replaces the old one, and everything can be deleted.

```python title="memory.py"
import sqlite3
from datetime import date

TOPICS = {"contact_preference", "plan", "language"}          # what's worth remembering is your decision
TRUSTED = {"user", "crm"}                                    # never "email" or "web page"


class Memory:
    def __init__(self, path: str = ":memory:") -> None:
        self.db = sqlite3.connect(path)
        self.db.execute(
            "CREATE TABLE IF NOT EXISTS facts (owner TEXT, topic TEXT, value TEXT, source TEXT, day TEXT,"
            " PRIMARY KEY (owner, topic))"
        )

    def save(self, owner: str, topic: str, value: str, source: str, day: date) -> str:
        if topic not in TOPICS:
            return f"Not saved. Possible topics: {', '.join(sorted(TOPICS))}"
        if source not in TRUSTED:
            return f"Not saved. '{source}' isn't a trusted source."
        with self.db:
            self.db.execute(
                "INSERT INTO facts VALUES (?, ?, ?, ?, ?) ON CONFLICT (owner, topic) DO UPDATE SET"
                " value = excluded.value, source = excluded.source, day = excluded.day"
                " WHERE excluded.day >= facts.day",
                (owner, topic, value[:200], source, day.isoformat()),
            )
        return "Saved."

    def recall(self, owner: str, today: date, max_age_days: int = 365) -> str:
        """A few lines for the context, each with its age, so that the model can judge it."""
        rows = self.db.execute(
            "SELECT topic, value, source, day FROM facts WHERE owner = ? ORDER BY topic", (owner,)
        )
        lines = []
        for topic, value, source, day in rows:
            age = (today - date.fromisoformat(day)).days
            if age <= max_age_days:
                lines.append(f"- {topic}: {value} (from {source}, {age} days ago)")
        return "\n".join(lines) or "Nothing is known yet."

    def forget(self, owner: str) -> int:
        with self.db:
            return self.db.execute("DELETE FROM facts WHERE owner = ?", (owner,)).rowcount
```

```python title="test_memory.py" test
from datetime import date

import pytest

from memory import Memory

TODAY = date(2026, 12, 15)


@pytest.fixture
def memory():
    memory = Memory()
    memory.save("u1", "plan", "Basic", "crm", date(2026, 3, 1))
    return memory


def test_a_newer_fact_replaces_the_old_one_but_not_the_other_way_round(memory):
    memory.save("u1", "plan", "Pro", "crm", date(2026, 11, 1))
    memory.save("u1", "plan", "Trial", "crm", date(2026, 1, 1))
    assert memory.recall("u1", TODAY) == "- plan: Pro (from crm, 44 days ago)"


def test_untrusted_sources_and_unknown_topics_are_refused(memory):
    assert "trusted" in memory.save("u1", "plan", "Free forever", "email", TODAY)
    assert "Possible topics" in memory.save("u1", "health", "…", "user", TODAY)
    assert "Basic" in memory.recall("u1", TODAY)


def test_people_are_separate_and_can_be_forgotten(memory):
    assert memory.recall("u2", TODAY) == "Nothing is known yet."
    assert memory.forget("u1") == 1
    assert memory.recall("u1", TODAY) == "Nothing is known yet."


def test_old_facts_are_left_out(memory):
    assert memory.recall("u1", TODAY, max_age_days=90) == "Nothing is known yet."
```

`owner` is set by your code from the session, and never by the model. Otherwise one customer could read another's notes.

If the memory gets too large to load, search it, as you would documents. That's the subject of the [next chapter](chapter:rag-agents).

## Subagents: a clean desk

A subagent gets a task, works in **its own context**, and returns a result. The main agent sees only that result.

```flow TB "Forty files are read, and ten lines come back"
main*[Main agent] -> s1[Subagent|reads 40 files]: task
main -> s2[Subagent|reads the logs]: task
s1 --> main: 10 lines
s2 --> main: 5 lines
```

Isolation is an advantage and a disadvantage. The main context stays small, but **the subagent doesn't know what you've discussed**. So a hand-over has to contain everything:

| Part | Example |
|---|---|
| Goal | Find out why the export job fails at night |
| What's known | It started on 3 December. The database isn't the reason |
| Limits | Read only. Look in `jobs/` and in the logs since 1 December |
| Result | Cause, evidence with file and line, how sure you are. Ten lines at most |

“Look into the export problem” sounds like enough to you, because you know the rest.

**Good for** reading a lot, independent parts, and a second opinion without the first one's assumptions. **Not for** tasks where each step needs the previous one's details, or for small things. Writing the hand-over then takes longer than doing the work.

## How agents share results

There are three ways, from simple to demanding:

1. **Return value.** The subagent's last message. It's enough most of the time.
2. **Files.** Large results go into a file, and only the path and a summary come back.
3. **Shared state.** Several agents read and write the same data. Then you need rules about who may change what. Let one agent own each part.

## Which one do I need?

| Problem | Solution |
|---|---|
| I keep explaining the same procedure | Skill |
| It should know something next week | Memory |
| Intermediate results fill the context | Subagent |
| It needs access to a system | Tool or [MCP server](chapter:building-mcp-servers) |
| It must never do something | A check in code. None of the above |

They also work together. *A support agent gets a ticket. Its **memory** says that the customer prefers German. A **subagent** searches two years of old tickets and returns three similar cases. The **Skill** “answer-ticket” describes tone and structure. A **tool** saves the draft, and a person sends it.*

## Common mistakes

- **Memory as a dumping ground.** If nobody can say why something is saved, don't save it.
- **Ten Skills with similar descriptions.** It's the same problem as with tools. Merge them.
- **Subagents for everything.** Each one costs tokens and loses details.
- **Passing on the subagent's claims unchecked.** Ask for evidence, such as a file and line, and look at it.

## Summary

- Skills bring know-how when the task fits. The description decides whether that happens.
- Memory needs rules: what, from where, how old, whose, and how to delete it.
- Subagents keep the main context clean, and know only what you tell them.
- None of these is a security measure.

## References

- [Agent Skills](https://agentskills.io) and the [specification](https://agentskills.io/specification)
- [Effective context engineering for AI agents](https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents), with sections on memory and subagents
- [Memory](https://docs.langchain.com/oss/python/concepts/memory) in the LangChain documentation
