---
title: Packaging, deployment and DevOps
article: Taking a Python application from local development to production
description: Structure a project, put it in a small Docker image, check every push with GitHub Actions, and find out quickly when something breaks.
phase: 3
level: advanced
minutes: 360
requires: [testing-quality, fastapi, databases-async]
why: You have an app worth running. Deploying it is mostly about removing differences between your laptop and the server, and lock files, tests and environment variables have already done half of that.
objectives:
  - "Lay out a project that installs cleanly"
  - "Build a small Docker image that doesn't run as root"
  - "Run lint, types and tests on every push"
  - "Add health checks and logs that help when something fails"
outcome: A push to the main branch is checked automatically and produces an image you can run anywhere.
topics: [Packaging, pyproject.toml, Dependency management, Project organisation, Docker, Configuration, GitHub Actions, CI/CD, Deployment, Monitoring, Logging, Production debugging]
related:
  - { to: "chapter:claude-developer/deployment", why: "The extra things to watch when part of your app is a language model." }
versions: uv 0.13, setup-uv v10 and Docker
checked: 2026-12-15
exercise:
  title: From laptop to image to pipeline
  goal: "Package the task API so that a stranger can run it with one Docker command, and let GitHub check every change."
  steps:
    - "Move the code to `src/tasks/`, and read all settings through one `Settings` class."
    - "Write the Dockerfile from this chapter, build the image, and run it with the settings passed as environment variables."
    - "Check that the container isn't running as root with `docker run --rm --entrypoint id tasks`."
    - "Add the GitHub Actions workflow, push to a branch, and open a pull request."
    - "Break a test on purpose, and confirm that the pull request shows a failure."
  expected: "`docker run` starts the API and `/health` answers. The pull request shows a red check, then a green one after you fix the test."
  hints:
    - "Inside a container, listen on `0.0.0.0`. `127.0.0.1` can only be reached from inside."
    - "If each build reinstalls everything, check that the dependencies are copied and installed before your code."
  checklist:
    - "The image contains no `.env`, tests or `.git`"
    - "Starting without a required setting fails at once, with a clear message"
    - "The workflow installs with `--locked`"
    - "You can find one request in the logs by its id"
  challenge: "Deploy it to a host that offers a free or cheap tier. Afterwards, write down the steps to go back to the previous version, and try them."
---

"It works on my machine" usually means that the machine has something the server doesn't: another Python version, a package installed by hand, a setting you typed six months ago. Good deployment removes those differences one by one.

## A layout that scales

```text
tasks/
├── pyproject.toml
├── uv.lock
├── Dockerfile
├── .dockerignore
├── .env.example
├── src/tasks/
│   ├── __init__.py
│   ├── main.py
│   ├── settings.py
│   └── models.py
├── migrations/
└── tests/
```

The `src` folder looks like an extra step. It makes sure your tests import the **installed** package and not whatever happens to be in the current folder, so a missing file shows up now and not on the server.

```toml title="pyproject.toml"
[project]
name = "tasks"
version = "0.1.0"
requires-python = ">=3.14"
dependencies = [
    "fastapi[standard]>=0.168",
    "pydantic-settings>=2.16",
    "sqlalchemy>=2.1",
]

[dependency-groups]
dev = ["pytest>=9", "ruff>=0.17", "mypy>=2.4"]

[build-system]
requires = ["uv_build>=0.13,<0.14"]
build-backend = "uv_build"
```

Development tools go in a separate group, so production doesn't install them. With a build system declared, `uv build` also creates a wheel: one file that anyone can install. That's what you'd upload to PyPI if this were a library.

## Configuration

Keep one image and change its behaviour through the environment. Read everything in one place, so the app refuses to start if something is missing:

```python title="settings.py" run
import os

from pydantic import Field, SecretStr, ValidationError
from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    database_url: str
    api_key: SecretStr
    log_level: str = "INFO"
    max_tasks: int = Field(default=500, gt=0)


os.environ.update(DATABASE_URL="sqlite:///tasks.db", API_KEY="not-a-real-key", MAX_TASKS="50")
settings = Settings()      # type: ignore[call-arg]
print(settings.max_tasks + 1, settings.api_key)

del os.environ["API_KEY"]
try:
    Settings()             # type: ignore[call-arg]
except ValidationError as error:
    print(error.errors()[0]["loc"], error.errors()[0]["msg"])
```
```text
51 **********
('api_key',) Field required
```

Two details help later. The number arrived as text and came out as an `int`. And `SecretStr` prints as stars, so the key doesn't end up in a log by accident. Failing at startup is the point: you'd rather see it during the deploy than at the first request that needs the key.

## A small, careful Docker image

A container image is your app with everything it needs, down to the system libraries. This one is built in two stages. The first has the build tools, and only the result is copied into the second.

```docker title="Dockerfile"
FROM python:3.15-slim AS build
COPY --from=ghcr.io/astral-sh/uv:0.13.15 /uv /bin/
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy UV_NO_DEV=1
WORKDIR /app

# Dependencies first. This layer is reused until the lock file changes.
COPY pyproject.toml uv.lock ./
RUN uv sync --locked --no-install-project

COPY src ./src
RUN uv sync --locked --no-editable

FROM python:3.15-slim
RUN useradd --create-home app
COPY --from=build --chown=app:app /app/.venv /app/.venv
ENV PATH="/app/.venv/bin:$PATH" PYTHONUNBUFFERED=1
USER app
EXPOSE 8000
CMD ["uvicorn", "tasks.main:app", "--host", "0.0.0.0", "--port", "8000"]
```

- **Order matters.** Docker reuses a step if nothing before it changed. Your code changes hourly, and your dependencies monthly, so install them in that order.
- **`--locked`** stops the build if `uv.lock` doesn't match `pyproject.toml`, instead of quietly choosing new versions.
- **`USER app`**: if someone finds a way to run code in your app, they aren't root inside the container.
- **`PYTHONUNBUFFERED=1`** makes logs appear straight away. Without it, the last lines before a crash can be lost.

Add a `.dockerignore` with at least `.venv`, `.git`, `.env` and `tests`. Then:

```bash
docker build -t tasks .
docker run --rm -p 8000:8000 --env-file .env tasks
```

## Check every push

Continuous integration runs your checks on a clean machine, so "I forgot to run the tests" stops being possible.

```yaml title=".github/workflows/ci.yml"
name: CI
on:
  push:
    branches: [main]
  pull_request:

permissions:
  contents: read

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: astral-sh/setup-uv@v10
        with:
          enable-cache: true
      - run: uv sync --locked
      - run: uv run ruff check .
      - run: uv run ruff format --check .
      - run: uv run mypy src
      - run: uv run pytest
```

`permissions: contents: read` limits what a compromised step could do. For the same reason, many teams pin actions to a full commit hash instead of a tag like `@v7`, since a tag can be moved. uv's own docs show it that way.

```flow TB "From a push to a running release, with a way back"
push[git push] -> ci*[Lint, types, tests]
ci -> stop[Stop]: fails
ci -> image[Build image|tagged with the commit]: passes
image -> migrate[Run migrations]
migrate -> release[Start the new version]
release -> health[Is /health OK?]
health -> live+[Send traffic to it]: yes
health --> back[Keep the old version]: no
```

Tag images with the commit hash and not only `latest`. When something breaks, you want to know exactly what's running, and to start the previous one without building it again.

## Where to run it

| Option | You manage | Good for |
|---|---|---|
| Platform service (Render, Railway, Fly.io, Cloud Run) | Your image and its settings | Most small and medium apps |
| Virtual server with Docker | Updates, firewall, certificates, backups | Learning how it works, or predictable cost |
| Kubernetes | A great deal | Many services and a team to run them |

Start at the top of the table. Check current prices yourself, as free tiers change often.

Whichever you choose: use a managed database if you can, since backups are the part people skip. Serve HTTPS only. And run migrations as a separate step before the new version starts, because two copies of the app starting together would both try.

## Knowing that it's broken

Add a health route for the platform to call. Keep it cheap, and don't have it fail just because an optional service is down, or your host will restart a healthy app.

Then logs. One JSON object per line can be searched, and a request id ties together everything that one request did:

```python title="logs.py" run
import json
import logging
import sys
from contextvars import ContextVar

request_id: ContextVar[str] = ContextVar("request_id", default="-")


class JsonFormatter(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        line = {"level": record.levelname, "request": request_id.get(), "message": record.getMessage()}
        if record.exc_info:
            line["error"] = self.formatException(record.exc_info).splitlines()[-1]
        return json.dumps(line)


handler = logging.StreamHandler(sys.stdout)
handler.setFormatter(JsonFormatter())
logging.basicConfig(level=logging.INFO, handlers=[handler])

request_id.set("a1b2")          # in an app, middleware sets this for each request
logging.info("creating task")
try:
    {}["title"]
except KeyError:
    logging.exception("could not create task")
```
```text
{"level": "INFO", "request": "a1b2", "message": "creating task"}
{"level": "ERROR", "request": "a1b2", "message": "could not create task", "error": "KeyError: 'title'"}
```

A `ContextVar` keeps a separate value for each request, even when many run at once on one event loop. A global variable would mix them up.

For numbers, four cover most problems: how many requests, how many fail, how long they take, and how full the machine is. Look at the slowest 5% and not the average. An average of 200 ms can hide a tenth of your users waiting three seconds.

### When production misbehaves

1. **What changed?** Most incidents follow a deploy or a settings change. If one did, go back first and investigate second.
2. Find one failing request, and follow its id through the logs.
3. Reproduce it locally with the same input.
4. Write the failing test, then fix it.

## Common mistakes

- **Secrets baked into the image.** Anyone who can pull it can read them, even if a later step deletes the file. Pass them when it runs.
- **`FROM python:latest`.** The next build might use a different Python. Name the version.
- **Local files as storage.** Container disks are thrown away on each deploy. Use a database or object storage.
- **No way back.** Try your rollback before you need it.

## How much of this do you need?

A script that runs nightly on your own machine needs none of it. A small API for five colleagues needs the lock file, the tests and a platform service, and Docker is optional. Add the rest when an outage would really cost someone something. Every piece here is also one more thing to maintain.

## Summary

- Same lock file, same image, different environment variables.
- Two build stages, dependencies before code, and not as root.
- CI runs exactly the commands that you run locally.
- Know what's running, watch errors and slow requests, and be able to go back.

## References

- [Python Packaging User Guide](https://packaging.python.org/en/latest/)
- [Using uv in Docker](https://docs.astral.sh/uv/guides/integration/docker/) and [in GitHub Actions](https://docs.astral.sh/uv/guides/integration/github/)
- [Docker: building best practices](https://docs.docker.com/build/building/best-practices/)
- [FastAPI: deployment concepts](https://fastapi.tiangolo.com/deployment/concepts/)
- [The Twelve-Factor App](https://12factor.net/)
