---
title: Databases and async Python
article: Storing data properly, and doing more than one thing at a time
description: SQL basics, SQLAlchemy models, transactions and migrations, then what async and await really do and when they help.
phase: 3
level: advanced
minutes: 420
requires: [fastapi]
why: The task API forgets everything when it restarts. A database fixes that, and it's also the first place where waiting time matters, which is what async is for.
objectives:
  - "Write the SQL behind the four basic operations, safely"
  - "Map tables to Python classes with SQLAlchemy"
  - "Keep related changes together in a transaction"
  - "Use `asyncio` for many waiting tasks, and know when it doesn't help"
outcome: Your API keeps its data, survives failures halfway through, and can change its tables without losing anything.
topics: [SQL, SQLite, PostgreSQL, Connections, CRUD, ORM, SQLAlchemy, Migrations, Transactions, async and await, Concurrency, Background tasks, Database testing]
related:
  - { to: "project:task-api", why: "Add persistent storage to the API project." }
  - { to: "chapter:agentic-ai/frameworks", why: "Agent frameworks save their state with the same ideas: rows, transactions and resuming." }
versions: SQLAlchemy 2.1 and Alembic 1.20
checked: 2026-12-15
exercise:
  title: Give the task API a memory
  goal: "Replace the dictionary in the task API with a database, and prove that a failure leaves no half-finished change."
  steps:
    - "Add `sqlalchemy` and `alembic`, and create `User` and `Task` models with a foreign key."
    - "Write a `get_session` dependency that opens a session for each request and closes it afterwards."
    - "Create the tables through an Alembic migration, not `create_all`."
    - "Add a route that moves all tasks from one user to another and writes one audit row, in a single transaction."
    - "In a test, force an error after the tasks are moved, and check that nothing changed."
  expected: "Tasks survive a restart. The forced error leaves the tasks with their original owner and no audit row."
  hints:
    - "`with session.begin():` commits at the end, or rolls everything back if there's an error."
    - "For tests, use an in-memory SQLite engine with `StaticPool`, and override `get_session`."
  checklist:
    - "There's no SQL built with f-strings anywhere"
    - "`alembic upgrade head` on an empty database creates everything"
    - "The rollback test fails if you remove the transaction"
    - "Columns you filter by have an index"
  challenge: "Run the same tests against PostgreSQL in Docker. Something will probably behave differently. Write down what."
---

Two topics share this chapter because they meet at the same spot: the moment your program asks a database for something and has to wait.

## SQL first, then the shortcuts

You can use a library that writes SQL for you, and you should still be able to read what it writes. Python includes SQLite, a complete database in a single file, so there's nothing to install.

```python title="raw_sql.py" run
import sqlite3

db = sqlite3.connect(":memory:")
db.execute("CREATE TABLE task (id INTEGER PRIMARY KEY, title TEXT NOT NULL, owner TEXT NOT NULL, done INTEGER DEFAULT 0)")

db.executemany("INSERT INTO task (title, owner) VALUES (?, ?)", [("Write docs", "asha"), ("Fix bug", "ravi"), ("Plan sprint", "asha")])
db.execute("UPDATE task SET done = 1 WHERE title = ?", ("Write docs",))
db.execute("DELETE FROM task WHERE owner = ?", ("ravi",))
db.commit()

owner = "asha"
for row in db.execute("SELECT id, title, done FROM task WHERE owner = ? ORDER BY id", (owner,)):
    print(row)
```
```text
(1, 'Write docs', 1)
(3, 'Plan sprint', 0)
```

Create, read, update, delete. Nearly everything else is a refinement of those four.

> [!WARNING]
> The `?` marks aren't a style choice. If you write `f"... WHERE owner = '{owner}'"`, someone can send `x' OR '1'='1` as their name and read every row. That's **SQL injection**. Always pass values separately.

**SQLite or PostgreSQL?** SQLite is excellent for learning, tests, desktop apps and small sites. It allows one writer at a time. PostgreSQL is a separate server that handles many writers, more data types and stricter checks. If several processes will write, start with PostgreSQL.

## Tables as classes

An **ORM** maps rows to objects. SQLAlchemy is the one you'll meet most.

```python title="models.py" run
from sqlalchemy import ForeignKey, create_engine, select
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, mapped_column, relationship


class Base(DeclarativeBase):
    pass


class User(Base):
    __tablename__ = "user"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(unique=True)
    tasks: Mapped[list["Task"]] = relationship(back_populates="owner")


class Task(Base):
    __tablename__ = "task"
    id: Mapped[int] = mapped_column(primary_key=True)
    title: Mapped[str]
    done: Mapped[bool] = mapped_column(default=False)
    owner_id: Mapped[int] = mapped_column(ForeignKey("user.id"), index=True)
    owner: Mapped[User] = relationship(back_populates="tasks")


if __name__ == "__main__":
    engine = create_engine("sqlite://")
    Base.metadata.create_all(engine)

    with Session(engine) as session:
        session.add(User(name="asha", tasks=[Task(title="Write docs"), Task(title="Plan sprint", done=True)]))
        session.commit()

    with Session(engine) as session:
        query = select(Task).join(Task.owner).where(User.name == "asha", Task.done.is_(False))
        for task in session.scalars(query):
            print(task.id, task.title, task.owner.name)
```
```text
1 Write docs asha
```

`Mapped[str]` makes a required column, and `Mapped[str | None]` an optional one. The **foreign key** means that the database itself refuses a task whose owner doesn't exist. Let the database enforce what it can. Your code isn't the only thing that will ever write to it.

### The N+1 problem

An ORM hides queries, which is pleasant until you list 100 tasks and print each owner's name. That's one query for the tasks, and then one more for each new owner. You won't see it with three rows on your laptop. Create the engine with `echo=True` now and then to read the SQL, and load what you need up front:

```python
from sqlalchemy.orm import selectinload

select(Task).options(selectinload(Task.owner))
```

## Transactions: all of it, or none of it

Moving credit from one account to another is two updates. If the program dies between them, the money is gone. A transaction makes the pair act as one.

```python title="transfer.py" run
from sqlalchemy import CheckConstraint, create_engine
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, mapped_column


class Base(DeclarativeBase):
    pass


class Account(Base):
    __tablename__ = "account"
    __table_args__ = (CheckConstraint("balance >= 0"),)
    name: Mapped[str] = mapped_column(primary_key=True)
    balance: Mapped[int]


def transfer(session: Session, source: str, target: str, amount: int) -> None:
    with session.begin():                       # commit at the end, or roll back on any error
        session.get_one(Account, target).balance += amount
        session.flush()                         # the first update has reached the database
        session.get_one(Account, source).balance -= amount


engine = create_engine("sqlite://")
Base.metadata.create_all(engine)
with Session(engine) as session, session.begin():
    session.add_all([Account(name="asha", balance=100), Account(name="ravi", balance=0)])

for amount in (70, 70):
    with Session(engine) as session:
        try:
            transfer(session, "asha", "ravi", amount)
            print("moved", amount)
        except IntegrityError:
            print("refused", amount)

with Session(engine) as session:
    print({name: session.get_one(Account, name).balance for name in ("asha", "ravi")})
```
```text
moved 70
refused 70
{'asha': 30, 'ravi': 70}
```

The second transfer had already given Ravi the money when the check failed. The rollback took it back.

Keep transactions short. Don't call a web API inside one, because it holds locks while you wait.

## Changing tables later: migrations

`create_all` only makes tables that don't exist yet. It never alters one. Once real data exists, you change tables with **migrations**: small scripts, kept in Git and applied in order. Alembic writes the first draft by comparing your models with the database:

```bash
uv add alembic
uv run alembic init migrations
uv run alembic revision --autogenerate -m "add due date to task"
uv run alembic upgrade head
```

You have to point `migrations/env.py` at your `Base.metadata` once. After that, **read each generated file before you run it**. A renamed column looks like "drop one, add another" to Alembic, and running that would delete the data.

A safe way to change a table that's in use: add the new column as optional, deploy code that fills it, fill in the old rows, and only then make it required.

## What async really does

Most backend time is spent waiting: for a database, another API, a disk. Async lets one thread do something else in the meantime. It's one cook with several pots on the stove, not several cooks.

```python title="waiting.py" run
import asyncio
import time


async def fetch(name: str, seconds: float) -> str:
    await asyncio.sleep(seconds)          # stands in for a network call
    return f"{name} done"


async def main() -> None:
    start = time.perf_counter()
    for name in ("a", "b", "c"):
        await fetch(name, 0.2)
    print(f"one by one: {time.perf_counter() - start:.1f}s")

    start = time.perf_counter()
    async with asyncio.TaskGroup() as group:
        tasks = [group.create_task(fetch(name, 0.2)) for name in ("a", "b", "c")]
    print(f"together: {time.perf_counter() - start:.1f}s", [t.result() for t in tasks])


asyncio.run(main())
```
```text
one by one: 0.6s
together: 0.2s ['a done', 'b done', 'c done']
```

`await` marks the points where this function may pause and let another run. Between two `await`s, nothing else runs. That has two results:

- `async` code with a blocking call in it blocks everybody.
- `async` doesn't speed up calculation. For heavy number work, use more processes, or a library that does it in C.

A `TaskGroup` waits for all its tasks, and cancels the rest if one fails. Put a limit on how many run at once, or your script will open 5,000 connections:

```python title="limited.py" run
import asyncio


async def main() -> None:
    limit = asyncio.Semaphore(3)
    running = peak = 0

    async def work(n: int) -> int:
        nonlocal running, peak
        async with limit:
            running += 1
            peak = max(peak, running)
            await asyncio.sleep(0.01)
            running -= 1
            return n * n

    results = await asyncio.gather(*(work(n) for n in range(10)))
    print(results)
    print("most at once:", peak)


asyncio.run(main())
```
```text
[0, 1, 4, 9, 16, 25, 36, 49, 64, 81]
most at once: 3
```

## Async with a database

SQLAlchemy has an async version, and it needs an async driver: `aiosqlite` for SQLite, `asyncpg` or psycopg for PostgreSQL. Install the extra too, with `uv add "sqlalchemy[asyncio]" aiosqlite`. Without it, the import fails with an error about `greenlet`.

```python title="async_db.py" run
import asyncio

from sqlalchemy import select
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from models import Base, Task, User


async def main() -> None:
    engine = create_async_engine("sqlite+aiosqlite://")
    async with engine.begin() as connection:
        await connection.run_sync(Base.metadata.create_all)

    sessions = async_sessionmaker(engine, expire_on_commit=False)
    async with sessions.begin() as session:
        session.add(User(name="asha", tasks=[Task(title="Write docs")]))

    async with sessions() as session:
        print((await session.scalars(select(Task.title))).all())
    await engine.dispose()


asyncio.run(main())
```
```text
['Write docs']
```

Should you? If your routes are plain `def` with a normal session, FastAPI runs them in threads, and that serves a lot of traffic. Move to async when you have many requests that mostly wait, or long-lived connections such as streaming. Don't mix both styles in one service unless you have to.

## Work that shouldn't hold up the reply

FastAPI's `BackgroundTasks` runs something after the response has gone out, which suits a confirmation email. It lives in the same process, so a restart loses it. For anything that must happen, write a row to a jobs table or use a proper queue such as Celery or Dramatiq, so that another process can pick it up and try again.

## Testing with a database

Use a real database in tests, not a fake session. For quick tests, in-memory SQLite is fine, with one detail: every connection normally gets its own empty database, so share a single one.

```python title="test_tasks.py" test
import pytest
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from models import Base, Task, User


@pytest.fixture
def session():
    engine = create_engine("sqlite://", poolclass=StaticPool)
    Base.metadata.create_all(engine)
    with Session(engine) as session:
        yield session


def test_tasks_start_open(session):
    session.add(User(name="asha", tasks=[Task(title="Write docs")]))
    session.commit()
    assert session.scalars(select(Task)).one().done is False
```

SQLite and PostgreSQL don't behave the same. Types, locking and some SQL differ. If you run PostgreSQL in production, run the tests against it in CI too.

## Common mistakes

- **One global session.** Sessions aren't meant to be shared between requests or threads. Create one per request.
- **No index on a column you filter by.** Fast with 100 rows, painful with a million.
- **Forgetting `await`.** You get a coroutine object instead of a result, plus a "was never awaited" warning. Don't ignore that warning.
- **Swallowing a database error and carrying on.** The session is now in a failed state. Roll back first.

## Trade-offs

An ORM saves time on everyday queries and gets in the way on complicated ones. It's fine to write plain SQL for a report through `session.execute(text(...))` with parameters. Async handles more waiting connections per process, and in exchange it makes stack traces longer and limits which libraries you can use. Neither is free, so add them when you can name the problem that they solve.

## Summary

- Pass values as parameters. Never build SQL from strings.
- Let the database guard its own rules with keys and constraints.
- Wrap changes that belong together in one transaction, and change tables through migrations.
- Async is for waiting, not for calculating.

## References

- [SQLAlchemy: ORM quick start](https://docs.sqlalchemy.org/en/21/orm/quickstart.html) and [asyncio support](https://docs.sqlalchemy.org/en/21/orm/extensions/asyncio.html)
- [Alembic tutorial](https://alembic.sqlalchemy.org/en/latest/tutorial.html)
- [`asyncio`: coroutines and tasks](https://docs.python.org/3/library/asyncio-task.html)
- [PostgreSQL tutorial](https://www.postgresql.org/docs/current/tutorial.html)
- [SQL injection prevention, from OWASP](https://cheatsheetseries.owasp.org/cheatsheets/SQL_Injection_Prevention_Cheat_Sheet.html)
