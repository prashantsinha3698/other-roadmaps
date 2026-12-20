---
title: Python backend development with FastAPI
article: Building REST APIs with Python and FastAPI
description: Build a task API with validated input, clear errors, sign-in and automatic documentation, and test it without starting a server.
phase: 3
level: intermediate
minutes: 360
requires: [functions-modules-oop, files-apis-automation, testing-quality]
why: You've called other people's APIs. Now you build one, so the status codes, JSON and type hints from earlier chapters all come back with you on the other side.
objectives:
  - "Design routes and status codes that a client can rely on"
  - "Validate requests and shape responses with Pydantic"
  - "Share setup and sign-in checks through dependencies"
  - "Decide between `def` and `async def` for an endpoint"
outcome: You have a working, tested task API with interactive documentation.
topics: [Backend fundamentals, FastAPI, Routing, HTTP methods, Request and response models, Pydantic, Validation, Dependencies, Authentication, Exceptions, API documentation, Async endpoints]
related:
  - { to: "project:task-api", why: "The full project brief that continues from this chapter's code." }
  - { to: "chapter:claude-developer/python-apps", why: "Put a FastAPI service in front of an LLM, with streaming." }
versions: FastAPI 0.168 and Pydantic 2.14
checked: 2026-12-15
exercise:
  title: Build the task API
  goal: "Take the code from this chapter and finish the missing parts, with a test for each."
  steps:
    - "Create a project with `uv add \"fastapi[standard]\"` and `uv add --dev pytest`."
    - "Type in the app from this chapter, and run it with `uv run fastapi dev main.py`."
    - "Add `PATCH /tasks/{task_id}` that changes only the fields that were sent."
    - "Add `?done=true` filtering, and `limit` with a maximum of 100, to the list."
    - "Write tests for the normal case, a missing task, an invalid body and a missing token."
  expected: "All routes appear at `/docs`, every error has a sensible status code, and the tests pass without a running server."
  hints:
    - "`body.model_dump(exclude_unset=True)` gives only the fields that the client sent."
    - "`Query(ge=1, le=100)` sets limits on a query parameter."
  checklist:
    - "A task title can't be empty or 10,000 characters long"
    - "A missing task returns 404, not 500 or an empty 200"
    - "Creating returns 201"
    - "One user can't see or change another user's tasks, and a test proves it"
  challenge: "Replace the fixed tokens with a real sign-in: hash passwords with `pwdlib` and issue short-lived JWTs, following FastAPI's security tutorial."
---

A backend is a program that waits for requests, checks them, does something, and answers. FastAPI's main idea is that your **type hints** already describe what a valid request looks like, so it uses them to check the input, convert it, and write the documentation.

## The smallest useful API

```python title="hello.py" check
from fastapi import FastAPI

app = FastAPI()


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}
```

```bash
uv add "fastapi[standard]"
uv run fastapi dev hello.py
```

Open `http://127.0.0.1:8000/docs`. There's a page where you can try every route, generated from the code. `dev` restarts the server whenever you save. For production there's `fastapi run`, which doesn't.

## How a request travels

```flow TB "Your function runs only if everything before it passed"
c[Client] -> r[Match the route]: POST /tasks
r -> v*[Validate with Pydantic]
v -> e[422 with details]: not valid
v -> d[Dependencies|who is this?]
d -> u[401]: no valid token
d -> f+[Your function]
f -> o[Response model|filters the output]
```

Most of the work happens before your code. By the time your function starts, the input has been checked, so you don't write `if "title" not in body`.

## Models for what comes in and what goes out

```python title="main.py" check
from typing import Annotated
from uuid import UUID, uuid4

from fastapi import Depends, FastAPI, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, Field

app = FastAPI(title="Tasks")


class TaskIn(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    priority: int = Field(default=3, ge=1, le=5)


class TaskOut(TaskIn):
    id: UUID
    done: bool


class StoredTask(TaskOut):
    owner: str          # never leaves the server


TASKS: dict[UUID, StoredTask] = {}
TOKENS = {"asha-token": "asha", "ravi-token": "ravi"}      # stand-in for real sign-in
bearer = HTTPBearer()


def current_user(credentials: Annotated[HTTPAuthorizationCredentials, Depends(bearer)]) -> str:
    user = TOKENS.get(credentials.credentials)
    if user is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid token")
    return user


User = Annotated[str, Depends(current_user)]


def own_task(task_id: UUID, user: User) -> StoredTask:
    task = TASKS.get(task_id)
    if task is None or task.owner != user:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Task not found")
    return task


OwnTask = Annotated[StoredTask, Depends(own_task)]


@app.post("/tasks", status_code=status.HTTP_201_CREATED, response_model=TaskOut)
def create_task(body: TaskIn, user: User) -> StoredTask:
    task = StoredTask(**body.model_dump(), id=uuid4(), done=False, owner=user)
    TASKS[task.id] = task
    return task


@app.get("/tasks", response_model=list[TaskOut])
def list_tasks(user: User) -> list[StoredTask]:
    return [task for task in TASKS.values() if task.owner == user]


@app.post("/tasks/{task_id}/complete", response_model=TaskOut)
def complete_task(task: OwnTask) -> StoredTask:
    task.done = True
    return task


@app.delete("/tasks/{task_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_task(task: OwnTask) -> None:
    del TASKS[task.id]
```

There are three models on purpose. `TaskIn` is what a client may send. Someone who adds `"owner": "admin"` to the body gets nowhere, because that field isn't in it. `TaskOut` is what a client may see. `response_model` drops everything else, so `owner` can't leak even though the function returns it.

## Dependencies: the part worth learning properly

`Depends` says "run this first, and give me the result". `current_user` turns a token into a user, or stops the request. `own_task` builds on it: it finds the task **and** checks who it belongs to.

That second one closes the most common security hole in APIs. It's easy to check that someone is signed in, then forget to check that task 42 is *theirs*. Put the check in the dependency, and no route that uses `OwnTask` can forget.

It answers 404 rather than 403 for someone else's task. A 403 would confirm that the id exists.

Dependencies also make testing easy, because you can swap them:

```python title="test_main.py" test
import pytest
from fastapi.testclient import TestClient

from main import TASKS, app

client = TestClient(app)
ASHA = {"Authorization": "Bearer asha-token"}
RAVI = {"Authorization": "Bearer ravi-token"}


@pytest.fixture(autouse=True)
def empty_store():
    TASKS.clear()


def test_create_then_list():
    created = client.post("/tasks", json={"title": "Write tests"}, headers=ASHA)
    assert created.status_code == 201
    assert "owner" not in created.json()
    assert [t["title"] for t in client.get("/tasks", headers=ASHA).json()] == ["Write tests"]


def test_rejects_an_empty_title():
    response = client.post("/tasks", json={"title": ""}, headers=ASHA)
    assert response.status_code == 422
    assert response.json()["detail"][0]["loc"] == ["body", "title"]


def test_needs_a_valid_token():
    bad = {"Authorization": "Bearer nope"}
    assert client.get("/tasks", headers=bad).status_code == 401


def test_cannot_touch_someone_elses_task():
    task_id = client.post("/tasks", json={"title": "Private"}, headers=ASHA).json()["id"]
    assert client.post(f"/tasks/{task_id}/complete", headers=RAVI).status_code == 404
    assert client.delete(f"/tasks/{task_id}", headers=RAVI).status_code == 404
```

`TestClient` calls your app directly. No server, no port, and the whole file runs in well under a second.

## Methods and status codes

| Method | For | Safe to repeat? | Success code |
|---|---|---|---|
| GET | Reading | Yes | 200 |
| POST | Creating, or an action | No | 201, or 200 for an action |
| PUT | Replacing the whole thing | Yes | 200 |
| PATCH | Changing some fields | Usually | 200 |
| DELETE | Removing | Yes | 204 |

Use nouns in the URLs, and let the method be the verb: `POST /tasks`, not `/createTask`. The complete route above is an exception. "Complete this" is an action, and it may later do more than set one field.

## `def` or `async def`?

Both work, and the wrong choice can freeze your server.

- **`def`**: FastAPI runs it in a pool of threads. It's the safe default, and right for ordinary blocking libraries.
- **`async def`**: it runs on the one event loop that serves everybody. Use it when everything slow inside is awaited.

The trap is a blocking call inside `async def`:

```python
@app.get("/report")
async def report():
    time.sleep(5)          # nobody else gets an answer for 5 seconds
    requests.get(...)      # same problem
```

If you aren't sure, write `def`. The [databases and async chapter](chapter:databases-async) explains what `await` really does.

## Errors people can act on

FastAPI turns validation problems into a 422 that says which field failed. For your own rules, raise `HTTPException` with a message that a person can use. For errors from deeper in your code, register one handler rather than writing `try` in each route:

```python title="errors.py" check
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse


class QuotaReached(Exception):
    def __init__(self, limit: int) -> None:
        self.limit = limit


app = FastAPI()


@app.exception_handler(QuotaReached)
def quota_reached(request: Request, error: QuotaReached) -> JSONResponse:
    return JSONResponse({"detail": f"You can have {error.limit} open tasks"}, status_code=409)
```

Never send a raw exception message to the client. It can contain file paths, SQL or other people's data. Log it, and reply with something plain.

## Common mistakes

- **Returning 200 with `{"error": ...}`.** Clients check the status code, so use it.
- **Returning database objects directly.** The day someone adds a `password_hash` column, it's in your API. Always set a response model.
- **Keeping data in a global dictionary.** It's fine for this chapter. It disappears on restart, and two server processes would each have their own.
- **`allow_origins=["*"]` to fix a CORS error.** List the sites that need access. A wildcard is for public, read-only data.

## When to choose something else

FastAPI gives you an API and little more. If you want an admin screen, user accounts, forms and a database layer that already fit together, Django gives you those on the first day. Flask is smaller and has a huge number of add-ons, but you bring your own validation. FastAPI fits best when the API *is* the product: a backend for a separate frontend, a service behind other services, or a wrapper around a model.

## Summary

- Separate models for input, output and storage.
- Put sign-in **and** ownership checks in dependencies.
- Use `def` unless everything slow inside is awaited.
- Test through `TestClient`, including the requests that should be refused.

## References

- [FastAPI tutorial](https://fastapi.tiangolo.com/tutorial/) and its [security section](https://fastapi.tiangolo.com/tutorial/security/)
- [Pydantic: models](https://docs.pydantic.dev/latest/concepts/models/)
- [Concurrency and async/await, from the FastAPI docs](https://fastapi.tiangolo.com/async/)
- [OWASP API Security Top 10](https://owasp.org/API-Security/)
