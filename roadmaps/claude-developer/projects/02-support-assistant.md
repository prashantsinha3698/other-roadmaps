---
title: Support assistant with tools
description: An assistant for a small shop that looks up orders, answers from policy, and asks a person before it refunds anything.
problem: "Customers ask about their own orders. A model that can't look them up either guesses or sends people away."
usecase: "First-line support for a shop, a booking service or an internal helpdesk."
level: intermediate
hours: 14 to 20 hours
requires: [prompt-context-engineering, advanced-api]
stack: [Python 3.15, Anthropic SDK, SQLite, Pydantic, pytest]
requirements:
  - "Looks up orders and their status, for the signed-in customer only"
  - "Answers policy questions from a short policy document, and says which rule applies"
  - "Suggests refunds, which are carried out only after a person approves the exact amount"
  - "Hands over to a person when it's unsure, or when the customer asks, with a short summary"
  - "Reads one uploaded document, such as a photo or PDF of a receipt, and returns checked fields"
  - "Records every tool call, with its arguments and result"
steps:
  - { title: Test data first, text: "Make a SQLite database with about 50 invented orders for five customers, including strange cases." }
  - { title: Write the loop by hand, text: "Two reading tools, the loop from [chapter 4](chapter:advanced-api), and a maximum number of rounds." }
  - { title: Put the rules in code, text: "The customer's id comes from the session and never from the model. Check each tool's input." }
  - { title: Add refunds, text: "The tool creates a request. A second command lets a person approve or refuse it." }
  - { title: Receipts, text: "Use structured output with Pydantic, then check that the sum fits the lines." }
  - { title: Attack it, text: "Ask for another customer's order. Put instructions into an order note. Claim to be the manager." }
result: "A terminal or simple web chat where “Where's my order?” gets the real status, and “Refund me 9,000” ends up in a queue for a person."
tests:
  - "A customer can't see somebody else's order, whatever arguments the tool gets"
  - "A refund isn't carried out without approval, and approving twice pays once"
  - "The loop stops at the maximum number of rounds"
  - "At least 20 evaluation cases: right tool, right facts, and refusals where they're due"
challenges:
  - ["It promises things that the policy doesn't allow", "Give it the policy text, ask it to name the rule, and add each broken promise to your evaluation."]
  - ["It calls the wrong tool", "Improve the descriptions first. Say when not to use each tool."]
extensions:
  - "Cache the policy and the tool definitions, and show the saving"
  - "Turn the tools into an MCP server"
  - "Connect it to a Salesforce developer org in place of SQLite, with read-only access"
run: ["uv sync", "uv run python -m support.seed   # creates invented data", "uv run support --customer c1", "uv run support-approve   # the person's side"]
---

## How it fits together

```flow TB "Reading is automatic. Money needs a person"
c[Customer] -> loop*[Tool loop]
loop -> m[Claude]
m --> loop
loop -> read[Look up order|this customer only]
loop -> ask[Request refund]
read -> db[SQLite]
ask -> q[Approval queue]
q -> person+[A person decides]
person -> db
```

## Folder structure

```text
support/
├── policy.md
├── src/support/
│   ├── loop.py        # model, tools, maximum rounds
│   ├── tools.py       # descriptions and checks
│   ├── orders.py      # database access, no AI in here
│   ├── approvals.py
│   └── receipts.py    # structured output
├── evals/cases.yaml
└── tests/
```

> [!NOTE]
> Use invented customers. Don't test with real personal data.
