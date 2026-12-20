---
title: Concurrency and performance
article: Finding out why it's slow, then choosing the right fix
description: Measure with profilers first, then choose between better algorithms, threads, processes and asyncio, with the GIL explained along the way.
phase: 2
level: advanced
minutes: 420
requires: [data-structures, advanced-python]
why: Sooner or later something is too slow. People then reach for threads or a faster language, when the real cause is usually one line. This chapter puts measuring first.
objectives:
  - "Find the slow part with a profiler, instead of guessing"
  - "Tell waiting from calculating, and choose threads, processes or async accordingly"
  - "Recognise a race condition, and prevent it"
  - "Reduce memory use with generators and the right types"
outcome: When something is slow, you can say where the time goes, what you'd change and how much it would help.
topics: [Profiling, timeit, CPU-bound, I/O-bound, GIL, Free threading, Threads, Processes, asyncio, Race conditions, Locks, Queues, Memory]
related:
  - { to: "chapter:databases-async", why: "Async in depth, with a database." }
  - { to: "chapter:numpy-pandas", why: "The biggest speed-up for number work." }
versions: Python 3.15
checked: 2026-12-20
exercise:
  title: Make a slow program fast, with proof
  goal: "Take a deliberately slow program, and make it at least ten times faster while its tests keep passing."
  steps:
    - "Write a program that reads 200 text files, counts the words, and finds the words that appear in every file. Use lists and nested loops at first."
    - "Write three tests for the result."
    - "Profile it. Write down the two lines that take the most time before you change anything."
    - "Fix the algorithm first. Measure again."
    - "Then try threads for the reading and processes for the counting. Measure each one by itself."
  expected: "A table with each version, its time and one sentence on why. The change of algorithm should beat everything else."
  hints:
    - "`set.intersection(*sets)` replaces the nested loops."
    - "Run each measurement several times, and take the smallest number."
  checklist:
    - "You measured before and after every change"
    - "At least one change didn't help, and you removed it"
    - "The tests pass with the final version"
  challenge: "Make it work on files that are together larger than your memory."
---

There are only two reasons why a program is slow: it's **calculating**, or it's **waiting**. The fixes have nothing in common. So the first job is always to find out which one it is.

## Measure first

Guesses about speed are usually wrong, including those of experienced people. Python comes with the tools.

```python title="measure.py" run
import cProfile
import pstats
from timeit import timeit


def common_slow(a: list[int], b: list[int]) -> list[int]:
    return [x for x in a if x in b]


def common_fast(a: list[int], b: list[int]) -> list[int]:
    known = set(b)
    return [x for x in a if x in known]


a, b = list(range(3000)), list(range(1500, 4500))
assert common_slow(a, b) == common_fast(a, b)

slow = timeit(lambda: common_slow(a, b), number=3)
fast = timeit(lambda: common_fast(a, b), number=3)
print("more than 20 times faster:", slow / fast > 20)

with cProfile.Profile() as profile:
    common_slow(a, b)
stats = pstats.Stats(profile)
print("profiled calls:", stats.total_calls > 0)
```
```text
more than 20 times faster: True
profiled calls: True
```

- **`timeit`** compares small pieces of code. It repeats them, to even out noise.
- **`python -m cProfile -s cumulative app.py`** lists every function with the number of calls and the time spent. Look at `cumtime`, which includes everything the function called.
- **A sampling profiler** looks at the running program many times a second, and hardly slows it down. Python 3.15 includes one, `python -m profiling.sampling`. [py-spy](https://github.com/benfred/py-spy) does the same for older versions, and can attach to a process that's already running in production.

Then use this order. Each step is cheaper and usually more effective than the next:

1. **Do less.** Remove work, cache a result, ask the database for 20 rows and not 20,000.
2. **Use a better algorithm or container.** A `set` instead of a `list`, as above.
3. **Use a library written in C or Rust.** NumPy, Polars, `orjson`.
4. **Do several things at once.** That's the rest of this chapter.

## The GIL, in three sentences

Standard Python has a **global interpreter lock**: only one thread runs Python code at any moment. While a thread waits for a network, a disk or a database, it lets go of the lock, so others can run. That's why threads help with waiting and don't help with calculating.

A separate **free-threaded** build of Python has no such lock, and is officially supported since version 3.14. Not every library works well with it yet, and code that runs on one thread is somewhat slower. Know that it exists, and check your dependencies before you rely on it.

```flow TB "Which tool for which kind of slow?"
q*[Where does the time go?] -> w[Waiting|network, disk, database]
q -> c[Calculating|pure Python]
w -> t+[Threads|up to some hundreds]
w -> a+[asyncio|thousands of connections]
c -> p+[Processes|one per core]
c -> n+[NumPy or Polars|work done in C or Rust]
```

## Threads: for waiting

```python title="threads.py" run
import time
from concurrent.futures import ThreadPoolExecutor


def download(n: int) -> int:
    time.sleep(0.1)               # stands in for a slow server
    return n * 10


start = time.perf_counter()
with ThreadPoolExecutor(max_workers=10) as pool:
    results = list(pool.map(download, range(10)))

print(results)
print("under half a second:", time.perf_counter() - start < 0.5)
```
```text
[0, 10, 20, 30, 40, 50, 60, 70, 80, 90]
under half a second: True
```

One after another, this takes a full second. `pool.map` keeps the order of the results, and raises an exception from a worker when you reach its result. Never ignore the returned values, or you'll never hear about the errors.

## When threads step on each other

Threads share memory. If two of them read a value, change it and write it back, one update can get lost. That's a **race condition**.

```python title="race.py" run
import threading
import time


class Account:
    def __init__(self) -> None:
        self.balance = 100
        self.lock = threading.Lock()

    def withdraw_unsafe(self, amount: int) -> None:
        if self.balance >= amount:
            time.sleep(0.01)      # another thread gets in here
            self.balance -= amount

    def withdraw(self, amount: int) -> None:
        with self.lock:
            self.withdraw_unsafe(amount)


for method in ("withdraw_unsafe", "withdraw"):
    account = Account()
    threads = [threading.Thread(target=getattr(account, method), args=(100,)) for _ in range(3)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    print(method, account.balance)
```
```text
withdraw_unsafe -200
withdraw 0
```

The check and the change have to happen as one step. A **lock** lets one thread in at a time. Keep the locked part short, and never take two locks in different orders in different places, because then two threads can wait for each other for ever. That's a **deadlock**.

Better still, don't share. Give each thread its own data, or pass work through a `queue.Queue`, which does its own locking.

The same race exists between two web servers and one database row. A Python lock can't help there. You need a transaction or a unique constraint, which is why [the SQL chapter](chapter:sql-postgresql) comes back to it.

## Processes: for calculating

Each process has its own Python, its own memory and its own lock, so four of them really use four cores.

```python title="processes.py" run
import math
from concurrent.futures import ProcessPoolExecutor


def count_primes(limit: int) -> int:
    return sum(1 for n in range(2, limit) if all(n % d for d in range(2, math.isqrt(n) + 1)))


if __name__ == "__main__":
    with ProcessPoolExecutor(max_workers=4) as pool:
        print(list(pool.map(count_primes, [5_000, 10_000, 15_000, 20_000])))
```
```text
[669, 1229, 1754, 2262]
```

There's a price. Arguments and results are copied between processes, and starting one takes time. Give each process a large piece of work. A process pool for a task that takes a millisecond is slower than a plain loop.

The `if __name__ == "__main__":` line isn't optional here. Each new process imports your file, and without the guard, each would start more processes.

## asyncio: for very many waits

Async runs many waiting tasks on **one** thread. Each task gives up control at an `await`. It uses far less memory per task than threads do, so it suits thousands of open connections. It needs libraries that support it, and one blocking call stops everything.

```python title="mixed.py" run
import asyncio
import time


def old_blocking_library(n: int) -> int:
    time.sleep(0.1)
    return n


async def main() -> None:
    start = time.perf_counter()
    results = await asyncio.gather(*(asyncio.to_thread(old_blocking_library, n) for n in range(5)))
    print(results, "in parallel:", time.perf_counter() - start < 0.4)

    try:
        async with asyncio.timeout(0.05):
            await asyncio.sleep(1)
    except TimeoutError:
        print("gave up in time")


asyncio.run(main())
```
```text
[0, 1, 2, 3, 4] in parallel: True
gave up in time
```

`asyncio.to_thread` is the bridge for a library that isn't async. `asyncio.timeout` belongs around every call that could hang. [Databases and async](chapter:databases-async) goes deeper into task groups and limits.

## Memory

A program that uses too much memory is killed without a traceback, and that's confusing the first time. Three habits prevent most of it:

- Read in pieces. Loop over a file instead of calling `.read()`, and use generators between the steps.
- Don't keep what you don't need. A cache with no size limit is a memory leak with a nice name. Write `@lru_cache(maxsize=1000)`.
- Use compact types. A million numbers in a list take several times as much space as in a NumPy array.

`tracemalloc` in the standard library shows which lines allocated the most.

## Common mistakes

- **Optimising without a measurement.** You make the code harder to read and the program no faster.
- **More workers than the other side can take.** 200 threads against a database with 100 connections cause errors. Limit yourself to what's available.
- **Threads for calculations.** On standard Python, it's as slow as before and harder to debug.
- **Sharing a list between processes.** Each process changes its own copy. Return results instead.

## Trade-offs

Everything that runs at the same time costs you readability and repeatable tests. If a nightly job takes four minutes and nobody is waiting for it, leave it alone. Speed is worth paying for when a person waits, when a bill grows with the time, or when the job no longer fits in the night.

## Summary

- Measure, then change one thing, then measure again.
- Waiting: threads, or asyncio for very many. Calculating: processes, or a C library.
- Check-then-change on shared data needs a lock.
- A better algorithm beats more workers.

## References

- [`concurrent.futures`](https://docs.python.org/3/library/concurrent.futures.html) and [`threading`](https://docs.python.org/3/library/threading.html)
- [The Python profilers](https://docs.python.org/3/library/profile.html)
- [Python support for free threading](https://docs.python.org/3/howto/free-threading-python.html)
- [Time complexity of Python operations](https://wiki.python.org/moin/TimeComplexity)
