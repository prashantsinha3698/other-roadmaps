---
title: Understanding LLMs and agentic AI
article: "AI Chatbots vs AI Agents: What Actually Makes a System Agentic?"
description: What a language model does, what a loop and tools add to it, and how to tell whether your problem needs an agent.
phase: 1
level: beginner
minutes: 240
why: “Agent” is used for everything from a chat window to a script with one API call. If you know what the word means, you can judge products, designs and job descriptions, including your own.
objectives:
  - "Explain how a chatbot, a workflow and an agent differ"
  - "Describe the agent loop, and what state it keeps"
  - "Name the limits that tools don't remove"
  - "Recognise a task that doesn't need an agent"
outcome: You can look at a task and say what kind of system it needs, and why.
topics: [LLM fundamentals, AI assistants, Chatbots, Autonomous agents, Agentic systems, Agent loops, Planning, Reasoning, Tool execution, State, Context, Limitations, When not to use an agent]
related:
  - { to: "chapter:claude-developer/llms-and-claude", why: "Tokens, costs and model choice in more detail." }
  - { to: "guide:choosing-an-architecture", why: "Decision charts for use later, when you're designing." }
versions: Python 3.15
checked: 2026-12-15
exercise:
  title: Sort ten real tasks
  goal: "Learn to see which tasks need an agent, and which need something simpler."
  steps:
    - "Write down ten tasks from your work or studies that AI might help with."
    - "For each one: are the steps always the same? Does it need outside information? What does a mistake cost? How would you notice it?"
    - "Sort them: ordinary code, one model call, a fixed workflow, an agent, or leave it to a person."
    - "Run the small agent from this chapter, and change the script so that it makes a mistake. What does the loop do?"
    - "For the one task that you marked as an agent, describe the smallest workflow that might also do it."
  expected: "A table with ten rows and a reason for each. Most people end up with one or two agents at most."
  hints:
    - "“It would be impressive” isn't a reason."
    - "If you can draw the steps as a flowchart, it's probably a workflow."
  checklist:
    - "Every row has a reason that mentions the steps, the cost of mistakes or the checking"
    - "At least three tasks need no AI or only one call"
    - "I can explain the loop without looking at the code"
  challenge: "Find a product that calls itself an agent. Which parts of the loop can you see in it, and which can't you?"
---

Ask a chatbot where your parcel is, and it explains how to track parcels. Ask an agent, and it looks up the order, sees that it's stuck, and offers to open a case. The difference isn't a smarter model. Both may use the same one. The difference is what's been built around it.

## What the model itself does

A large language model gets text and continues it, piece by piece. From training, it has learned a lot about language, facts and code. By itself:

- It knows nothing after its training ended, and nothing about your data.
- It can't do anything. It only produces text.
- It remembers nothing between two requests.
- It doesn't know when it's wrong.

Everything else comes from software around it.

## Four levels

```flow LR "Each step adds freedom, cost and risk"
a[One call|text in, text out] -> b[Chatbot|adds history]
b -> c[Workflow|your code sets the steps]
c -> d*[Agent|the model sets the steps]
```

**One call.** Summarise this, translate that, put this email into a category. Simple, cheap and easy to test. Most useful AI features are this.

**Chatbot or assistant.** The program sends the earlier messages along each time, so it seems to remember. Many assistants can also use a few tools.

**Workflow.** Several steps, some with a model, in an order that **you** wrote. First sort the request, then search, then draft, then check.

**Agent.** You give it a goal and tools, and **the model decides what to do next**, again and again, until it's finished.

So the question “is it agentic?” has a practical answer: *who chooses the next step?* If your code does, it's a workflow. If the model does, based on what just happened, it's an agent. There's plenty of space in between, and “agentic system” is often used for all of it.

## The loop

Without the marketing, an agent is a loop:

1. Send the goal, the history and a list of tools to the model.
2. The model answers with either a final answer or a request to use a tool.
3. **Your code** runs the tool, and adds the result to the history.
4. Back to step 1.

Here's the whole thing. A scripted stand-in plays the model, so you can run it without an API key and see each step:

```python title="agent.py"
from collections.abc import Callable
from dataclasses import dataclass, field
from typing import Any


@dataclass
class Reply:
    """What a model sends back: text, or a request to use a tool."""

    text: str = ""
    tool: str | None = None
    args: dict[str, Any] = field(default_factory=dict)


Message = dict[str, Any]
Model = Callable[[list[Message]], Reply]


def run_agent(goal: str, model: Model, tools: dict[str, Callable[..., Any]], max_steps: int = 6) -> str:
    history: list[Message] = [{"role": "user", "content": goal}]          # this is the agent's state
    for step in range(1, max_steps + 1):
        reply = model(history)
        if reply.tool is None:
            return reply.text
        try:
            result = tools[reply.tool](**reply.args)
        except Exception as error:
            result = f"error: {error}"                                     # the model may recover
        print(f"{step}. {reply.tool}({reply.args}) -> {result}")
        history.append({"role": "assistant", "tool": reply.tool, "args": reply.args})
        history.append({"role": "tool", "content": result})
    return "Stopped: too many steps."
```

```python title="parcel.py" run
from agent import Message, Reply, run_agent

ORDERS = {"1042": {"parcel": "P-77"}}
PARCELS = {"P-77": "held at customs since 3 December"}


def scripted_model(history: list[Message]) -> Reply:
    """Stands in for a real model. It looks at the history, as a real one would."""
    results = [m["content"] for m in history if m["role"] == "tool"]
    if not results:
        return Reply(tool="get_order", args={"order_id": "1042"})
    if len(results) == 1:
        return Reply(tool="track_parcel", args={"parcel_id": results[0]["parcel"]})
    return Reply(text=f"Your order is {results[1]}. Shall I open a case?")


answer = run_agent(
    "Where is my order 1042?",
    scripted_model,
    {
        "get_order": lambda order_id: ORDERS[order_id],
        "track_parcel": lambda parcel_id: PARCELS[parcel_id],
    },
)
print(answer)
```
```text
1. get_order({'order_id': '1042'}) -> {'parcel': 'P-77'}
2. track_parcel({'parcel_id': 'P-77'}) -> held at customs since 3 December
Your order is held at customs since 3 December. Shall I open a case?
```

Look at the second step. The parcel number wasn't in the question. It came from the first result, so nobody could have written that call in advance. That's where an agent is useful.

Replace `scripted_model` with a call to a provider, and you have a real agent. Later chapters add good tools, limits and checks.

## State and context

The `history` is everything the agent has. It grows with each step, and all of it is sent again each time. That has three effects: long runs get expensive, they can exceed the model's **context window**, and important things get lost among unimportant ones. Deciding what goes in is called context engineering. It's the subject of the [next chapter](chapter:prompting-agents).

If the program crashes, the state is gone, unless you've saved it. Real systems do.

## Planning and reasoning

Many current models can **reason** before they answer: they write out intermediate steps. This helps with multi-step problems. It also takes time and money, and a well-written chain of thought can still lead to a wrong result.

An agent may also **plan**: write a list of steps first, then follow it and update it. For long tasks that helps, also because a person can read the plan before anything happens.

Don't take either as proof of understanding. Judge by results.

## Limits that tools don't remove

- **Errors add up.** Suppose each step goes right 95% of the time, and mistakes aren't noticed. After ten steps, all of them are right in only about 60% of runs (0.95 to the power of 10). So short paths and checks in between matter more than anything else.
- **It still makes things up**, including tool arguments and reports of success.
- **It can be misled.** Text that it reads while working can contain instructions. [Chapter 11](chapter:evaluation-guardrails) is about that.
- **The same task can go differently** each time. You have to test it many times, not once.
- **It doesn't feel responsible.** Somebody has to be, and it's whoever put it to work.

## When you don't need an agent

| Situation | Better |
|---|---|
| The rules are clear and complete | Ordinary code |
| One text in, one text out | A single call |
| The same steps every time | A workflow |
| A number from a database | A query |
| A mistake is expensive, and nobody would notice it | A person, perhaps with a draft from AI |

An agent fits when **the path differs each time**, the result **can be checked**, and a mistake **can be undone**. Finding the cause of a bug is a good example: every bug is different, a test shows whether the fix works, and Git brings back the old version.

## Common mistakes

- **Starting with an agent** because it sounds more advanced. Start with one call, and add only what's missing.
- **No limit on steps.** A confused agent then runs until the budget is gone.
- **Believing the final message.** “Done, I've updated the record” is text. Look at the record.

## Summary

- A model continues text. Tools, loops and state come from software.
- In a workflow, your code chooses the steps. In an agent, the model does.
- The loop is short. Making it reliable is the actual work.
- Use an agent if the path varies, results can be checked and mistakes can be undone.

## References

- [Building effective agents](https://www.anthropic.com/engineering/building-effective-agents), which separates workflows from agents in the way that this chapter does
- [A practical guide to building agents](https://openai.com/business/guides-and-resources/a-practical-guide-to-building-ai-agents/) from OpenAI
- [ReAct: Synergizing Reasoning and Acting in Language Models](https://arxiv.org/abs/2210.03629), the research paper behind the loop
