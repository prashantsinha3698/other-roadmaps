---
title: Docker in depth
article: Images, networks and volumes, and a whole system with one command
description: How images and layers work, small and safe Python images, Compose with health checks, volumes and networks, and how to debug a container.
phase: 5
level: intermediate
minutes: 480
requires: [linux-bash, servers-networking, packaging-deployment]
why: You've built one image. Real systems have an app, a worker, a database and a cache, and Docker Compose starts them all. Kubernetes and nearly every cloud service expect an image too, so it pays to understand what's in one.
objectives:
  - "Explain what a container is, and what it isn't"
  - "Order a Dockerfile so that rebuilding takes seconds"
  - "Describe a system of several services with Compose"
  - "Find out why a container stops, can't connect or grows too large"
outcome: A new colleague clones your repository, runs one command, and has the complete system on their laptop.
topics: [Images, Layers, Build cache, Multi-stage builds, Volumes, Networks, Compose, Health checks, Registries, Tags, Signals, Image scanning, Debugging]
related:
  - { to: "chapter:packaging-deployment", why: "The first Dockerfile, line by line." }
  - { to: "chapter:kubernetes", why: "The same containers, on many machines." }
versions: Docker Engine 29 and Compose v2 or newer
checked: 2026-12-20
exercise:
  title: The whole system in one command
  goal: "Run your API, a worker, PostgreSQL, Redis and Nginx with `docker compose up`, then break each part and watch what happens."
  steps:
    - "Write `compose.yaml` with all five services. Only Nginx has a port that's open to the outside."
    - "Add health checks, and let the API wait until the database is ready."
    - "Run migrations as a separate, one-time service before the API starts."
    - "Use `docker compose watch`, so that a saved file is taken over without a rebuild."
    - "Stop the database while requests are coming in. Delete a container. Then delete the volume, and explain what's gone."
    - "Compare the size of your image before and after a multi-stage build, and scan it with Docker Scout or Trivy."
  expected: "From a fresh clone, one command gives you a working system. After a container is deleted, the data is still there. After the volume is deleted, it isn't."
  hints:
    - "Inside Compose, the host name of the database is the name of its service, not `localhost`."
    - "`docker compose logs -f api` and `docker compose exec api sh` answer most questions."
  checklist:
    - "No password is in the image or in Git"
    - "The containers don't run as root"
    - "Changing one line of Python rebuilds in under five seconds"
    - "`docker compose down` finishes quickly and not after ten seconds"
  challenge: "Build the image for both Intel and ARM, and push it to GitHub's container registry."
---

## What a container is

A container is an ordinary Linux process that has been given blinkers. It sees its own file system, its own network and its own list of processes. It isn't a small virtual machine: there's no second operating system, which is why it starts in milliseconds. On a Mac or on Windows, Docker runs one hidden Linux machine, and all the containers live in it.

Three words that get mixed up:

- An **image** is the template: files plus a start command. It never changes.
- A **container** is a running copy of an image. Whatever it writes disappears along with it.
- A **registry** stores images, such as Docker Hub or GitHub's `ghcr.io`.

## Layers, and why order matters

Each instruction in a Dockerfile creates a layer, and Docker reuses a layer if nothing before it has changed. So what rarely changes goes first, and your code goes last:

```docker title="Dockerfile"
# syntax=docker/dockerfile:1
FROM ghcr.io/astral-sh/uv:python3.15-trixie-slim AS build
WORKDIR /app
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy
COPY pyproject.toml uv.lock ./
RUN --mount=type=cache,target=/root/.cache/uv uv sync --locked --no-dev --no-install-project
COPY src ./src
RUN --mount=type=cache,target=/root/.cache/uv uv sync --locked --no-dev --no-editable

FROM python:3.15-slim-trixie
RUN useradd --system --uid 10001 app
COPY --from=build --chown=app:app /app/.venv /app/.venv
ENV PATH="/app/.venv/bin:$PATH" PYTHONUNBUFFERED=1
USER app
EXPOSE 8000
CMD ["uvicorn", "tasks.main:app", "--host", "0.0.0.0", "--port", "8000"]
```

If you only change a file in `src`, the packages aren't installed again. If `COPY . .` stood at the top, every changed comma would cost you a minute.

This is a **multi-stage build**. The first stage has uv and the build tools. The second takes over only the finished environment, so the final image is smaller and contains less that could be attacked.

Some details that matter:

- **A secret in a layer stays there**, even if a later line deletes it. Use `RUN --mount=type=secret,id=token` for anything you need only while building.
- **`CMD` with square brackets** starts your program directly. As plain text, it starts a shell, and the shell doesn't pass on the stop signal. Then Docker waits ten seconds and kills everything.
- **`.dockerignore`** keeps `.git`, `.venv`, `.env` and test data out of the build.
- **Pin the base image** to a version such as `3.15-slim-trixie`. `latest` is a different image tomorrow.
- **Alpine isn't a shortcut.** Its different C library makes some Python packages compile for minutes or misbehave. `slim` is the better default.

## Compose: a system in a file

```yaml title="compose.yaml"
services:
  api:
    build: .
    ports: ["8000:8000"]
    environment:
      DATABASE_URL: postgresql+psycopg://tasks:${DB_PASSWORD:?set it in .env}@db:5432/tasks
      REDIS_URL: redis://cache:6379/0
    depends_on:
      migrate: { condition: service_completed_successfully }
      cache: { condition: service_healthy }
    healthcheck:
      test: ["CMD", "python", "-c", "import urllib.request as u; u.urlopen('http://localhost:8000/health', timeout=2)"]
      interval: 10s
      retries: 3
    develop:
      watch:
        - { action: sync+restart, path: ./src, target: /app/.venv/lib/python3.15/site-packages }

  worker:
    build: .
    command: ["celery", "-A", "tasks.jobs", "worker", "--loglevel=info"]
    environment:
      REDIS_URL: redis://cache:6379/0
    depends_on:
      cache: { condition: service_healthy }

  migrate:
    build: .
    command: ["alembic", "upgrade", "head"]
    environment:
      DATABASE_URL: postgresql+psycopg://tasks:${DB_PASSWORD}@db:5432/tasks
    depends_on:
      db: { condition: service_healthy }

  db:
    image: postgres:18
    environment:
      POSTGRES_USER: tasks
      POSTGRES_PASSWORD: ${DB_PASSWORD}
      POSTGRES_DB: tasks
    volumes: ["db-data:/var/lib/postgresql"]
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U tasks"]
      interval: 5s
      retries: 10

  cache:
    image: redis:8
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 5s

volumes:
  db-data:
```

Copy your migration files into the image as well if `migrate` should find them. Then:

```bash
docker compose up --build -d     # build, and start in the background
docker compose ps                # who's running, who's healthy?
docker compose logs -f api
docker compose exec db psql -U tasks
docker compose down              # stop and remove; volumes stay
docker compose down -v           # this deletes the data too
```

### Starting isn't being ready

`depends_on` without a condition waits only until the database **process** has started. It isn't accepting connections yet, so the API crashes at its first query. `service_healthy` waits for the health check. Build retries into your app as well, since the database can also disappear later.

### Networks

Compose puts all services into one private network, and each can reach the others **by service name**: `db:5432`, `cache:6379`. `localhost` inside a container is the container itself. That's the number-one mistake.

`ports: ["8000:8000"]` opens a port to the outside, with your machine on the left and the container on the right. The database has no `ports`, so it can't be reached from outside. If you want to connect to it from your own machine, write `"127.0.0.1:5432:5432"`, because without the address it's open to everyone in your network.

### Volumes

| Kind | Use it for |
|---|---|
| Named volume, `db-data:/var/lib/…` | Data that has to survive |
| Bind mount, `./src:/app/src` | Files that you edit while it runs |
| Nothing | Everything that may be lost |

A volume isn't a backup. It's a folder on one machine.

## When it doesn't work

| Problem | Look at |
|---|---|
| The container stops at once | `docker logs <name>`, then `docker inspect` for the exit code |
| Exit code 137 | Killed, usually for lack of memory. Look at `OOMKilled` in `inspect` |
| Exit code 1 | Your program raised an error. The traceback is in the log |
| "Connection refused" between services | Are you using `localhost`? Does the app listen on `0.0.0.0`? |
| The old code still runs | You forgot `--build` |
| The disk is full | `docker system df`, then `docker system prune` |

To look inside, use `docker compose exec api sh`. If it doesn't start at all, `docker run --rm -it --entrypoint sh <image>` gets you a shell in the image. `docker history <image>` shows which layer is the large one.

Set limits in production, such as `--memory 512m --cpus 1`. Without them, one container with a memory leak takes down all the others.

## Tags and registries

`docker push ghcr.io/asha/tasks:1.4.2` uploads an image. Give each image a tag that never moves, such as a version or the Git commit. If production runs `latest`, nobody can say what's running or go back to the version before. The safest is the **digest** (`@sha256:…`), which identifies the exact content.

On a Mac with an Apple chip you build ARM images, and most servers are Intel. `docker buildx build --platform linux/amd64,linux/arm64` builds for both. The error message `exec format error` means that you forgot.

## Safe images

- Run as a user without rights, as above.
- Rebuild regularly, at least monthly, so that the base image gets its updates. An image doesn't update itself.
- Scan for known holes in CI, with Trivy or Docker Scout.
- Never mount `/var/run/docker.sock` into a container you don't fully trust. That's the same as giving it root on the machine.

## Common mistakes

- **Data inside the container.** It's gone with the next deployment.
- **Several programs in one container.** Use one process per container, so that each can be restarted and scaled separately.
- **Migrations when the app starts.** With five copies, five run at once. Use a separate step.
- **Different images for test and production.** Build once, and take the same image through every stage. Only the environment variables change.

## Do you always need Docker?

No. A script on your laptop doesn't, and neither does a small app on a platform that builds it for you. Docker pays off when several services belong together, when colleagues have different machines, or when the target expects an image.

## Summary

- An image is a template in layers. A container is a process that can be thrown away.
- Rarely changed things go first, code goes last, secrets never go in.
- In Compose, services find each other by name, and health checks sort out the order.
- One immutable tag per build, and the same image everywhere.

## References

- [Dockerfile best practices](https://docs.docker.com/build/building/best-practices/)
- [Compose file reference](https://docs.docker.com/reference/compose-file/)
- [uv in Docker](https://docs.astral.sh/uv/guides/integration/docker/)
- [PostgreSQL image](https://hub.docker.com/_/postgres), including where each version keeps its data
