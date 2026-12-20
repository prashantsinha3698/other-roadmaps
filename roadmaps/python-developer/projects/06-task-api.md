---
title: Task-management API
description: A FastAPI backend with sign-in, PostgreSQL, migrations, tests and a Docker image that a stranger can run.
problem: "Tutorial APIs keep data in memory and trust every caller. A real one has to remember, check who's asking, and change over time without losing anything."
usecase: "The backend for a web or mobile app, or an internal tool that several people use."
level: advanced
hours: 20 to 30 hours
requires: [fastapi, databases-async, servers-networking, packaging-deployment]
stack: [FastAPI, Pydantic, SQLAlchemy 2.1, Alembic, PostgreSQL, pytest, Docker, GitHub Actions]
requirements:
  - "Register, sign in, and get a token that expires"
  - "Create, read, change, complete and delete tasks, with filters and paging"
  - "Nobody can read or change another person's tasks"
  - "All table changes go through migrations"
  - "Sharing a project with someone adds the member and an audit row together, or neither"
  - "A container image, and CI that runs lint, types and tests on each pull request"
steps:
  - { title: Design before code, text: "Write the list of routes with their methods and status codes, and draw the tables. Check it against what a screen would need." }
  - { title: Finish the in-memory version, text: "Complete the exercise in [the FastAPI chapter](chapter:fastapi). Keep its tests, since they'll tell you if the database version behaves differently." }
  - { title: Add the database, text: "Models, a session for each request, and the first Alembic migration. Run PostgreSQL in Docker from the start." }
  - { title: Real sign-in, text: "Hash passwords with `pwdlib`, and issue short-lived JWTs as FastAPI's security tutorial shows. Don't invent your own scheme." }
  - { title: Add sharing, text: "A task belongs to a project, and a project has members. Put the membership check in one dependency." }
  - { title: Package and check it, text: "The Dockerfile and workflow from [the packaging chapter](chapter:packaging-deployment), with PostgreSQL as a service in CI." }
  - { title: Deploy it, text: "Optional. If you do, use a managed database, set the secrets in the host's settings, and try a rollback once." }
result: "`docker compose up` starts the API and its database. `/docs` shows every route. Two test users can share one project and still can't see each other's private tasks."
tests:
  - "Each route: success, missing item, invalid body, no token, and somebody else's item"
  - "An expired token gets a 401"
  - "A forced error during sharing leaves no member and no audit row"
  - "Migrations run on an empty database, and back down again"
  - "Asking for 1,000 items per page is refused or limited"
challenges:
  - ["Tests that affect each other", "Run each test inside a transaction, and roll it back at the end."]
  - ["Lists that get slower over time", "Turn on `echo=True`, count the queries, then add `selectinload` or an index."]
  - ["Where permission checks go", "In dependencies, so a new route gets them by asking for an `OwnTask` or a `Member`."]
extensions:
  - "Due-date reminders from a separate worker process"
  - "Rate limiting on the sign-in route"
  - "A small frontend in any framework, to find out what's awkward about your API"
run: ["cp .env.example .env", "docker compose up --build", "# then open http://localhost:8000/docs"]
---

## How it fits together

```flow TB "One request, from the client to the database"
c[Client] -> api*[FastAPI]: token
api -> dep[Dependencies|user, session, permission]
dep -> svc[Task rules]
svc -> db+[PostgreSQL]
api --> log~[JSON logs|with a request id]
mig~[Alembic] --> db: before start
```

Keep the rules, such as “a completed task can't be edited”, in plain functions that take a session. The routes stay thin, and you can test the rules without HTTP.

## Folder structure

```text
task-api/
├── pyproject.toml
├── Dockerfile
├── compose.yaml
├── migrations/
├── src/tasks/
│   ├── main.py
│   ├── settings.py
│   ├── db.py             # engine and session
│   ├── models.py         # tables
│   ├── schemas.py        # what goes in and out
│   ├── deps.py           # user, session, permissions
│   ├── rules.py          # what's allowed
│   └── routes/           # auth.py, tasks.py, projects.py
└── tests/
```
