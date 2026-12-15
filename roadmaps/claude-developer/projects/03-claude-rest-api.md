---
title: Claude-powered REST service
description: A FastAPI service that streams answers, stores conversations, limits each user and keeps working when the provider doesn't.
problem: "Several apps in a company need the same AI feature. Without a shared service, each one has its own key, its own prompt and no idea of the costs."
usecase: "An internal AI service, or the backend of a web or mobile app."
level: intermediate
hours: 16 to 24 hours
requires: [python-apps]
stack: [Python 3.15, FastAPI, Anthropic SDK, PostgreSQL, Docker, pytest]
requirements:
  - "Users sign in, and see only their own conversations"
  - "Answers are streamed, and the stored version matches what the user saw"
  - "Each user has a daily token limit that survives a restart"
  - "Prompts live in versioned files, and each stored answer records its version"
  - "When the provider fails, the user gets a clear message, and nothing half-finished is stored as complete"
  - "`GET /usage` shows tokens and cost for each user and day"
steps:
  - { title: Design the API, text: "Write down routes, status codes and errors before any code." }
  - { title: Build it with a fake model, text: "Everything apart from one file should work without a key." }
  - { title: Add the database, text: "Users, conversations, messages and usage, with migrations." }
  - { title: Stream, text: "Decide what happens if the user closes the page halfway, and test that." }
  - { title: Limits and failure, text: "Timeouts, rate limits, and the daily limit for each user." }
  - { title: Package it, text: "A Dockerfile, a compose file for local use, and checks for each pull request." }
result: "`docker compose up` starts the service and database. The `/docs` page lets you sign in, start a conversation and watch the answer stream."
tests:
  - "One user can't read, continue or delete another's conversation"
  - "The daily limit returns 429, and counts tokens from failed answers too"
  - "A failure in mid-answer marks the message as incomplete"
  - "The whole suite runs without network access or an API key"
challenges:
  - ["The stored answer differs from the streamed one", "Build both from the same pieces, and save in a `finally` block with a status."]
  - ["Two requests at once get past the limit", "Reserve tokens in one database statement before the call, and correct the number afterwards."]
extensions:
  - "Add a small web page that uses the stream"
  - "Send a share of traffic to a second model, and compare cost and quality"
  - "Export traces with OpenTelemetry"
run: ["cp .env.example .env   # add your key", "docker compose up --build", "open http://localhost:8000/docs"]
---

## How it fits together

```flow TB "One file knows about the model. Everything else can be tested without it"
app[Web or mobile app] -> api*[FastAPI|sign-in, limits]
api -> svc[Conversation service]
svc -> db[PostgreSQL]
svc -> port[Model interface]
port -> claude[Claude client]
port --> fake~[Fake, in tests]
claude --> api: stream
```

## Folder structure

```text
claude-service/
├── Dockerfile
├── compose.yaml
├── prompts/assistant.v1.md
├── migrations/
├── src/service/
│   ├── api.py           # routes only
│   ├── conversations.py # rules, no HTTP and no SDK
│   ├── model.py         # interface, Claude client
│   ├── usage.py
│   └── db.py
└── tests/
```
