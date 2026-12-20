---
title: Integrations, queues and events
article: Connecting systems that fail at different times
description: Webhooks, payments, background jobs with Celery, RabbitMQ and Kafka, gRPC and GraphQL, with the habits that keep integrations from losing data.
phase: 3
level: advanced
minutes: 480
requires: [files-apis-automation, databases-async, nosql-redis]
why: Real products hardly ever stand alone. They take payments, send messages and sync with a CRM. Each of those can be slow, down or answer twice, and handling that well is what distinguishes a senior developer's integration.
objectives:
  - "Receive webhooks safely, including repeated and forged ones"
  - "Move slow work into a queue, with retries and a place for failures"
  - "Choose between a task queue, a message broker and an event log"
  - "Keep your database and your messages in agreement"
outcome: You can connect two systems so that a failure on either side delays the data, and never loses or doubles it.
topics: [Webhooks, Signatures, Idempotency, Celery, RabbitMQ, Kafka, Retries, Dead letters, Outbox, gRPC, GraphQL, WebSockets, OAuth clients, Circuit breakers]
related:
  - { to: "chapter:files-apis-automation", why: "Timeouts and retries, where all of this starts." }
  - { to: "project:order-service", why: "Payments, stock and email, connected by a queue." }
versions: Celery 5.7
checked: 2026-12-20
exercise:
  title: Payments that can't be counted twice
  goal: "Receive payment webhooks, process them in a worker, and survive every failure you can cause."
  steps:
    - "Create a free Stripe account in test mode, or write a small script that sends signed requests."
    - "Write a webhook route that checks the signature, stores the raw event with its id as a unique key, and answers within a second."
    - "Process the event in a Celery worker that marks the order as paid and sends a confirmation to a local test mailbox such as Mailpit."
    - "Send the same event five times. Send one with a wrong signature. Stop the worker halfway."
    - "Add a limit for retries, and a table or queue for events that keep failing."
  expected: "However often the event arrives, the order is paid once and one email is sent. Nothing is lost while the worker is stopped."
  hints:
    - "Check the signature on the raw bytes. Parsing the JSON and writing it again changes them."
    - "The unique key on the event id does the work. `INSERT … ON CONFLICT DO NOTHING` tells you whether it's new."
  checklist:
    - "The route does nothing slow"
    - "A test sends an event twice and checks for one email"
    - "You can see all failed events, and run one again"
  challenge: "Add a nightly job that compares your paid orders with the provider's list, and reports differences."
---

Inside your program, a function call works or raises an error. Between two systems there's a third outcome: **you don't know**. The request timed out. Did the payment go through or not? Everything in this chapter follows from that question.

## Idempotency: safe to repeat

If you don't know whether something happened, you have to be able to try again without harm. An operation is **idempotent** when doing it twice has the same effect as doing it once.

"Set the status to paid" is idempotent. "Add 100 to the balance" isn't. To make the second one safe, give each operation an id and remember which ids you've seen:

```python title="webhook.py" run
import hashlib
import hmac
import json
import sqlite3
import time

SECRET = b"whsec_for_this_example_only"
db = sqlite3.connect(":memory:")
db.executescript("CREATE TABLE event (id TEXT PRIMARY KEY, body TEXT); CREATE TABLE account (name TEXT, cents INTEGER); INSERT INTO account VALUES ('asha', 0);")


def sign(body: bytes, timestamp: int) -> str:
    return hmac.new(SECRET, f"{timestamp}.".encode() + body, hashlib.sha256).hexdigest()


def receive(body: bytes, timestamp: int, signature: str) -> str:
    if abs(time.time() - timestamp) > 300:
        return "400 too old"
    if not hmac.compare_digest(sign(body, timestamp), signature):
        return "400 bad signature"
    event = json.loads(body)
    with db:                                             # one transaction for both changes
        new = db.execute("INSERT INTO event VALUES (?, ?) ON CONFLICT DO NOTHING", (event["id"], body.decode())).rowcount
        if new:
            db.execute("UPDATE account SET cents = cents + ? WHERE name = ?", (event["cents"], event["to"]))
    return "200 done" if new else "200 already done"


body, now = json.dumps({"id": "evt_1", "to": "asha", "cents": 500}).encode(), int(time.time())
print(receive(body, now, sign(body, now)))
print(receive(body, now, sign(body, now)))
print(receive(body.replace(b"500", b"999"), now, sign(body, now)))
print(receive(body, now - 3600, sign(body, now - 3600)))
print(db.execute("SELECT * FROM account").fetchall())
```
```text
200 done
200 already done
400 bad signature
400 too old
[('asha', 500)]
```

Many things happen in these few lines:

- The **signature** proves that the sender knows the secret and that the body wasn't changed. Without it, anyone who finds the address can send you payments.
- The **timestamp** is part of the signature, so an old request can't be replayed next week.
- The **event id** is a primary key. Storing it and changing the balance happen in the same transaction, so there's no moment in which only one of them is true.
- The repeated event gets a **200**. Any error would make the sender try again for days.

When **you** call a payment provider, use the same idea from the other side. Send an `Idempotency-Key` header with a value that you saved before the call, so that a retry can't charge the customer twice.

### Webhooks or polling?

A **webhook** means that they call you when something happens. It's fast and efficient, and it arrives late, twice, out of order, or never. **Polling** means that you ask regularly. It's slower, and nothing is missed. Serious integrations do both: webhooks for speed, and a nightly comparison for correctness.

## Background jobs

Anything that takes longer than a second, or that depends on someone else's server, doesn't belong in a web request. Put it in a queue, answer at once, and let a separate process do it.

```flow LR "The web app hands over the work and goes on"
w*[Web app] -> q[Queue|Redis or RabbitMQ]: send the email
q -> a+[Worker 1]
q -> b+[Worker 2]
a --> f~[Failed jobs|look at these daily]: after 5 tries
```

**Celery** is the most widely used tool for this in Python:

```python title="jobs.py" run
from celery import Celery

app = Celery("shop", broker="memory://", backend="cache+memory://")
app.conf.update(task_always_eager=True, task_acks_late=True)      # eager: run at once, for this example

attempts = 0


class MailServerDown(Exception):
    pass


@app.task(bind=True, autoretry_for=(MailServerDown,), retry_backoff=True, retry_jitter=True, max_retries=5)
def send_receipt(self, order_id: int) -> str:
    global attempts
    attempts += 1
    if attempts < 3:
        raise MailServerDown
    return f"receipt for order {order_id} sent at attempt {self.request.retries + 1}"


print(send_receipt.delay(42).get())
```
```text
receipt for order 42 sent at attempt 3
```

In a real setup, the broker is `redis://…` or `amqp://…`, and you start workers with `celery -A jobs worker`. The important habits are the same for every queue:

- **Pass ids, not objects.** By the time the job runs, the data may have changed. Load it fresh.
- **Assume that it runs at least once.** With `acks_late`, a job whose worker crashes is run again. So the job has to be idempotent.
- **Wait longer after each failure, with some randomness.** Otherwise 10,000 jobs retry in the same second and bring the mail server down again.
- **Give up at some point.** A job that fails for ever blocks the others. Move it to a **dead-letter** list, and make sure that a person sees it.
- **Set a time limit.** One job that hangs occupies a worker for good.

Alternatives: **Dramatiq** and **RQ** are smaller, **arq** and **Taskiq** are built for async, and **Temporal** is for long processes with many steps. If you have PostgreSQL and a modest amount of work, a table of jobs with `SELECT … FOR UPDATE SKIP LOCKED` is a perfectly good queue.

## Queue, broker or log?

| | RabbitMQ | Kafka | AWS SQS |
|---|---|---|---|
| Think of it as | A post office | A newspaper archive | A post box you rent |
| After reading, a message is | Deleted | Kept, for days or for ever | Deleted |
| Several readers of the same message | Copies, through exchanges | Natural, each has its own position | With SNS in front |
| Order | Per queue | Per partition | Only in FIFO queues |
| Choose it for | Jobs and routing | Streams of events, replays, analytics | Jobs, without running a server |

Kafka is impressive, and most projects don't need it. A good reason is that many systems read the same events, or that you want to replay history. "We might grow" isn't one.

## Your database and your queue have to agree

This bug is in a great many codebases:

```python
session.commit()                    # the order is saved
send_receipt.delay(order.id)        # the process is killed right before this line
```

The order exists, and nobody ever sends the receipt. The other way round is no better: the job starts before the commit, and can't find the order.

The solution is called the **outbox**. Write the message into a table, in the **same transaction** as the order. A small separate process reads that table, sends the messages and marks them as sent. If it crashes in between, it sends one twice, and you're already prepared for that.

## Being a good client

```python title="breaker.py" run
from collections.abc import Callable


class CircuitBreaker:
    """Stop calling a service that keeps failing, then try again after a pause."""

    def __init__(self, failures: int, pause: float, clock: Callable[[], float]) -> None:
        self.limit, self.pause, self.clock = failures, pause, clock
        self.count, self.opened_at = 0, 0.0

    def call[T](self, func: Callable[[], T]) -> T:
        if self.count >= self.limit and self.clock() - self.opened_at < self.pause:
            raise RuntimeError("not even trying")
        try:
            result = func()
        except ConnectionError:
            self.count += 1
            self.opened_at = self.clock()
            raise
        self.count = 0
        return result


now = 0.0
breaker = CircuitBreaker(failures=2, pause=30, clock=lambda: now)


def down() -> str:
    raise ConnectionError("no answer")


for now, service in ((0, down), (1, down), (2, down), (40, lambda: "back again")):
    try:
        print(now, breaker.call(service))
    except (ConnectionError, RuntimeError) as error:
        print(now, error)
```
```text
0 no answer
1 no answer
2 not even trying
40 back again
```

If a service is down, waiting ten seconds for each request makes your app slow as well, and then it's down too. A circuit breaker fails at once instead. Combine it with short timeouts, respect `Retry-After`, and decide what the app does without the service: show older data, leave out a box, or put the work in the queue.

Wrap each partner in **one module of your own**, with your own names and exceptions. And keep the raw answers for a few weeks. When somebody says "you never sent us that", you'll be glad.

## Other ways to talk

- **GraphQL** lets the client say which fields it wants, in one request. It's good for many different screens, and harder to cache and protect. `strawberry` is the usual library.
- **gRPC** sends compact binary messages with a fixed contract in a `.proto` file. It's fast and strict, and made for calls between your own services, not for browsers.
- **WebSockets** keep a connection open in both directions: chats, live cursors. If only the server has news, **server-sent events** are simpler.
- **SOAP and file drops over SFTP** still run banks, insurers and large companies. `zeep` speaks SOAP. Don't laugh, this work is well paid.
- **MCP** offers your tools to AI applications. [The AI chapter](chapter:ai-automation) builds a server.

## Common mistakes

- **Doing the work inside the webhook route.** The sender waits a few seconds, gives up, and sends it again.
- **Retrying everything.** A 400 stays a 400. Retry timeouts, 429 and 5xx, and nothing else.
- **Assuming the right order.** "Paid" can arrive before "created". Store both, and work out the state from what you have.
- **No view of the queue.** Watch how long the oldest message has been waiting. That's the first number to go wrong.

## Summary

- Between systems, "I don't know" is a normal result. Make repeating safe.
- Check signatures on the raw body, store the event, answer quickly.
- Slow work goes into a queue, with growing pauses, a limit and a place for failures.
- Save messages in the same transaction as the data.

## References

- [Celery: first steps](https://docs.celeryq.dev/en/stable/getting-started/first-steps-with-celery.html) and [tasks](https://docs.celeryq.dev/en/stable/userguide/tasks.html)
- [Stripe: webhooks](https://docs.stripe.com/webhooks) and [idempotent requests](https://docs.stripe.com/api/idempotent_requests), good models even if you use another provider
- [RabbitMQ tutorials](https://www.rabbitmq.com/tutorials) in Python
- [Apache Kafka: introduction](https://kafka.apache.org/intro)
- [Transactional outbox](https://microservices.io/patterns/data/transactional-outbox.html)
