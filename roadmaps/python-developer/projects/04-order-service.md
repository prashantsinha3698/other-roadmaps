---
title: Order service with payments and events
description: A backend that takes orders, reserves stock, charges a card through a test provider and stays correct when any step fails.
problem: "Selling the last item twice, charging a customer twice, or losing an order after the payment went through: these bugs cost real money, and they only appear under load or when something breaks."
usecase: "A shop, ticket sales, bookings, or any system in which something scarce is sold."
level: advanced
hours: 30 to 40 hours
requires: [sql-postgresql, databases-async, nosql-redis, web-security, integrations-messaging]
stack: [FastAPI or Django, PostgreSQL, Redis, Celery or Redis Streams, Stripe test mode, pytest]
requirements:
  - "Two people can't buy the same last item, even at the same moment"
  - "The same request sent twice creates one order and one charge"
  - "The payment provider's webhook is verified, and can arrive twice or out of order"
  - "Events are written in the same transaction as the order, and sent afterwards"
  - "An order always has a clear state, and only allowed changes between states are possible"
  - "Only test keys and test cards. No real payment data touches your system"
steps:
  - { title: Draw the states, text: "From `pending` through `paid` to `shipped`, plus `cancelled` and `refunded`. Write down which changes are allowed. This drawing becomes a table in your tests." }
  - { title: Design the tables, text: "Products, stock, orders, order lines, payments, an outbox. Put the rules into the database where you can, for example `CHECK (stock >= 0)`." }
  - { title: Reserve stock safely, text: "One transaction, with a conditional `UPDATE` or a row lock. Then write a test in which 50 tasks want the last 10 items." }
  - { title: Add payments, text: "Use the provider's test mode. Send an idempotency key, and keep the network call outside the transaction." }
  - { title: Handle the webhook, text: "Check the signature, store the event's id, answer quickly, and do the work in the background." }
  - { title: Send events, text: "An outbox, and a process that sends what's in it. One consumer sends the confirmation, and another updates the sales figures." }
  - { title: Break it, text: "Stop the worker, the database, Redis and the fake provider, one after another, while orders come in. Write down what the customer sees each time." }
result: "A load test with 500 orders for 100 items ends with exactly 100 sold, 400 polite refusals, no double charge, and one confirmation for each order."
tests:
  - "50 simultaneous orders for 10 items: exactly 10 succeed"
  - "The same idempotency key gives the same answer and one charge"
  - "A webhook with a wrong signature is refused, and a repeated one changes nothing"
  - "If the process dies between saving and sending, the event is still sent later"
  - "An order can't go from `cancelled` to `paid`"
challenges:
  - ["The provider times out, and you don't know whether it charged", "Ask again with the same idempotency key, or look the payment up. Never create a second one."]
  - ["Reserved items that nobody pays for", "Give each reservation an expiry time, and release it with a job that's safe to run twice."]
  - ["Deadlocks when an order has several products", "Always lock the rows in the same order, for example by product id."]
extensions:
  - "Full-text product search with PostgreSQL"
  - "Discount codes with a limited number of uses, which is the same problem as the last item"
  - "Build it in both FastAPI and Django, and write about the difference"
run: ["docker compose up -d db redis", "uv run alembic upgrade head", "uv run fastapi dev src/shop/main.py", "uv run celery -A shop.jobs worker   # in a second terminal"]
---

## How it fits together

```flow TB "The order is saved first. Everything else follows from it"
c[Customer] -> api*[API]: order + key
api -> db+[PostgreSQL|order, stock, outbox]
api -> pay[Payment provider|test mode]
pay --> hook[Webhook|signature checked]
hook -> db
db -> relay[Outbox sender]
relay -> q[Queue]
q -> mail[Confirmation]
q -> stats[Sales figures]
```

Keep one question in mind with every step: what if the program stops exactly **here**? If the answer is "then we're inconsistent", either move the step into the transaction or make sure it can be repeated.

## Folder structure

```text
order-service/
├── compose.yaml
├── src/shop/
│   ├── main.py
│   ├── orders/           # states, rules, routes
│   ├── stock.py
│   ├── payments/         # provider interface, Stripe, a fake for tests
│   ├── outbox.py
│   └── jobs.py
├── migrations/
├── load/locustfile.py
└── tests/
    ├── test_states.py
    └── test_concurrency.py
```
