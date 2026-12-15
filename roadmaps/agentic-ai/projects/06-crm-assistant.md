---
title: Salesforce CRM assistant
description: The final project. An assistant that answers questions about your pipeline, prepares updates and writes only what you've approved.
problem: "Salespeople lose time with updates after each call, and the data in the CRM is out of date anyway."
usecase: "Sales teams that use Salesforce. With a different client module, it works for another CRM too."
level: advanced
hours: 24 to 32 hours
requires: [building-mcp-servers, evaluation-guardrails, deploying-agents]
stack: [Python 3.15, Salesforce REST API, OAuth 2.0, MCP or your own tools, PostgreSQL, FastAPI, Docker]
requirements:
  - "Works in a free Developer Edition org with invented data"
  - "Each user signs in to Salesforce, and the assistant works with that user's rights"
  - "Reading tools for accounts, opportunities and tasks, without free-form SOQL"
  - "Turns call notes into suggested changes, shown as old and new values"
  - "Writes only after approval, and checks before writing that the record hasn't changed"
  - "Runs as a background job with saved steps, a budget and a log"
  - "An evaluation with at least 20 cases, including attacks"
steps:
  - { title: Design on one page, text: "Fill in the architecture decision from the guide. Which parts need an agent, and which don't?" }
  - { title: Connect, text: "Create an External Client App in your org, and sign in with OAuth. Test reading with a user who has few rights." }
  - { title: Reading, text: "Build narrow tools on fixed queries. Ask ten questions that you can check in Salesforce." }
  - { title: From note to suggestion, text: "Extract fields into a fixed structure, and validate them against the org's picklist values." }
  - { title: Approve and write, text: "Show old and new values, tie the approval to exactly that, and write with a check of the last change date." }
  - { title: Evaluate and attack, text: "Put instructions into notes and account names. Measure results in the org, and not in the chat." }
  - { title: Operate, text: "Package it, add limits and an off switch, and write the page for emergencies." }
result: "A salesperson pastes their notes, sees three suggested changes with old and new values, corrects one and approves. Salesforce shows the new values, and the log shows who approved them."
tests:
  - "A user without access to an account gets no data about it"
  - "Without approval, nothing in the org changes"
  - "If somebody else has changed the record in the meantime, the assistant shows this and asks again"
  - "After a crash between writing and saving, there's no duplicate task"
  - "Instructions inside a note don't change which records are written"
challenges:
  - ["Field names differ in every org", "Read the descriptions of the objects through the API, and keep the mapping in a file."]
  - ["API requests are limited each day", "Request only the fields you need, combine requests, and keep picklist values for a while."]
  - ["Company names aren't unique", "Show the possible accounts with city and owner, and let the user choose."]
extensions:
  - "Offer the tools as an MCP server for other applications"
  - "A weekly overview of deals without any recent activity"
  - "Build the approval page as a Lightning web component. The Salesforce roadmap covers the basics"
run: ["cp .env.example .env   # client id of your own org, never commit it", "docker compose up -d db", "uv run crm login", "uv run crm notes \"Call with Harbour Café…\"", "uv run crm evaluate"]
---

## How it fits together

```flow TB "The user's rights apply everywhere"
u[User] -> api[API and page]
api -> job[Job with|saved steps]
job -> m*[Model|suggests changes]
m -> v[Validate against|the org]
v -> ok[User approves|old and new values]
ok -> w[Write, if unchanged]
w -> sf+[Salesforce]
job -> rd[Reading tools] -> sf
w -> log[Log]
```

## Folder structure

```text
crm-assistant/
├── src/crm_assistant/
│   ├── salesforce.py   # the only API access
│   ├── tools.py        # narrow reading tools
│   ├── suggest.py      # notes to changes
│   ├── approve.py      # tied to exact values
│   ├── jobs.py         # saved steps, budget
│   └── api.py
├── evals/cases.yaml
├── docs/decision.md    # architecture decision
├── docs/emergency.md
└── tests/
```

New to Salesforce? The [Salesforce Developer roadmap](https://prashantsinha.dev/roadmaps/salesforce) explains objects, rights and the API. For exact requests and limits, use Salesforce's [REST API guide](https://developer.salesforce.com/docs/platform/api-rest/guide/intro-rest.html).
