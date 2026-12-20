---
title: System design
article: From a vague idea to a system that holds
description: Estimate load, find the bottleneck, and use caching, replicas, queues, partitioning and consistency where they help, with two worked designs.
phase: 6
level: advanced
minutes: 600
requires: [nosql-redis, integrations-messaging, observability]
why: You know the parts by now. System design is choosing which ones a problem needs, and being able to say why. Interviews for experienced developers ask about it, and so does every larger project.
objectives:
  - "Turn a vague request into requirements with numbers"
  - "Estimate traffic, storage and the number of machines in your head"
  - "Name the bottleneck, and the cheapest way to remove it"
  - "Explain the price of every part that you add"
outcome: In 45 minutes you can design a system on a whiteboard, with numbers, failure cases and honest trade-offs.
topics: [Requirements, Estimates, Scaling, Load balancing, Caching, Replication, Sharding, Consistency, CAP, Queues, Idempotency, Rate limiting, Consistent hashing, Failure, Trade-offs]
related:
  - { to: "chapter:software-design", why: "The same thinking, inside one program." }
  - { to: "project:order-service", why: "A design with money, stock and unreliable partners." }
checked: 2026-12-20
exercise:
  title: Three designs on one page each
  goal: "Design a URL shortener, a notification service and a ride-sharing backend. Use at most 45 minutes and one page for each."
  steps:
    - "Write down five requirements and three numbers before you draw anything."
    - "Draw the simplest version that works for 1,000 users."
    - "Multiply the users by 1,000. Mark what breaks first, and change only that."
    - "Ask of every box: what happens when it's gone for ten minutes?"
    - "Write down two decisions that you're unsure about, and what would change your mind."
    - "Explain one design to someone else, and note the questions they ask."
  expected: "Three pages, each with numbers, a diagram, a data model, the most likely failure and one alternative that you rejected."
  hints:
    - "If you draw Kafka in the first five minutes, go back to the numbers."
    - "A day has about 100,000 seconds. That makes dividing easy."
  checklist:
    - "Each part solves a problem that your numbers show"
    - "You can say what a user sees when a part fails"
    - "The way data gets out is as clear as the way it gets in"
  challenge: "Read how a real company solved one of the three, and compare it with yours."
---

## A way through

```flow TB "In this order, also in an interview"
r[1. What should it do?|and what not] -> n[2. Numbers|users, requests, data]
n -> a[3. API and data|the most important questions]
a -> s*[4. Simplest design|one app, one database]
s -> b[5. What breaks first?|fix only that]
b -> f+[6. What if a part fails?]
b --> s: repeat
```

Most people start at step 4, or with a list of technologies. The first two steps decide what's right. "Design Twitter" has one answer for 10,000 users and quite another for 300 million.

## Requirements

**Functional:** what can users do? Choose the three or four most important, and say aloud what you're leaving out.

**Non-functional:** how fast, how reliable, how fresh? The questions that change a design most:

- How many reads are there for each write?
- May someone see old data for a few seconds?
- What's worse: an error, or a wrong answer?
- What may never be lost?

## Numbers in your head

You only need to know the size, not the exact figure.

```python title="estimate.py" run
users, writes_per_day, reads_per_day = 10_000_000, 0.2, 10
seconds, peak = 100_000, 3                                  # a day is 86,400 s, so round it

write_rate = users * writes_per_day / seconds
read_rate = users * reads_per_day / seconds
row_bytes, years = 500, 5
storage = users * writes_per_day * 365 * years * row_bytes

print(f"writes: {write_rate:.0f}/s, reads: {read_rate:,.0f}/s, at peak {read_rate * peak:,.0f}/s")
print(f"reads per write: {read_rate / write_rate:.0f}")
print(f"storage after {years} years: {storage / 1e12:.1f} TB")
```
```text
writes: 20/s, reads: 1,000/s, at peak 3,000/s
reads per write: 50
storage after 5 years: 1.8 TB
```

20 writes a second is nothing for PostgreSQL. 3,000 reads a second is fine with the right index, and comfortable with a cache. Two terabytes fit on one disk. So ten million users don't need a distributed database here. That's a surprise to many, and it's the whole point of the exercise.

| Operation | Rough time |
|---|---|
| Read from memory | 100 ns |
| Read from an SSD | 100 µs |
| Request within a data centre | 0.5 ms |
| Query with an index | 1 ms |
| Europe to America and back | 100 ms |

So a request may make a hundred small queries, or cross the Atlantic once.

## The tools, and their price

### More copies of the app

Put a load balancer in front, and keep nothing in the app's memory. This is easy and cheap, so do it first. It moves the problem to the database.

### Cache

It's right when the same thing is read often and may be a little old. [Cache-aside](chapter:nosql-redis) is the normal form. **The price:** stale data, and a new question: what happens if the cache is empty and all the requests hit the database together? Let only one request load the value, and vary the expiry times.

Static files and public pages belong in a **CDN**, close to the users.

### Read replicas

They take over reading. **The price:** they lag behind a little. Someone changes their name, reloads the page and sees the old one. So read your own changes from the main database for a short while.

### Partitioning

When one machine can't hold the data or the writes, you divide it by a key, for example the customer. This is **sharding**. **The price** is high: queries across all parts become slow, transactions across parts become difficult, and a bad key sends all the traffic to one part. Try an index, a larger machine and archiving first.

If you assign with `hash(key) % n`, adding one machine moves nearly everything. **Consistent hashing** moves only a part:

```python title="ring.py" run
from bisect import bisect
from hashlib import sha256


def number(text: str) -> int:
    return int.from_bytes(sha256(text.encode()).digest()[:8])


class Ring:
    def __init__(self, nodes: list[str], points: int = 200) -> None:
        self.ring = sorted((number(f"{node}#{i}"), node) for node in nodes for i in range(points))
        self.keys = [position for position, _ in self.ring]

    def node(self, key: str) -> str:
        return self.ring[bisect(self.keys, number(key)) % len(self.ring)][1]


keys = [f"user:{n}" for n in range(10_000)]
four, five = ["a", "b", "c", "d"], ["a", "b", "c", "d", "e"]

simple = sum(number(k) % 4 != number(k) % 5 for k in keys)
before, after = Ring(four), Ring(five)
ring = sum(before.node(k) != after.node(k) for k in keys)
print(f"modulo moves {simple / 100:.0f}% of the keys, the ring {ring / 100:.0f}%")
```
```text
modulo moves 80% of the keys, the ring 19%
```

### Queues

Anything the user doesn't have to wait for goes into a queue. It absorbs peaks and survives the failure of the part behind it. **The price:** the result comes later, messages can come twice, and you need to watch how long the queue is.

### Microservices

They solve a problem of **organisation**: many teams that want to release independently. **The price:** every function call between them can now fail, take long or come twice. Begin with one well-structured application. Split off a part when there's a reason, such as a very different load.

## Consistency

When two machines hold the same data and the connection between them breaks, you have to choose: **refuse** (consistent) or **answer, perhaps with old data** (available). That's what the **CAP theorem** says. And even without a failure, keeping copies strictly equal costs time.

Decide for each piece of data, not for the whole system. The number of likes may be wrong for a few seconds. An account balance may not. Seats are in between: show availability from the cache, but check it in a transaction when someone books.

## When parts fail

Ask about every arrow in your diagram: what if it takes 30 seconds?

- **Time limits** on every call, always shorter than the one the caller has.
- **Retries** with growing, random pauses, and only for what can safely be repeated.
- A **circuit breaker** stops calling a service that keeps failing, and gives it time to recover.
- **A simpler answer** instead of an error: no recommendations today, but the shop works.
- **Rejecting early.** When overloaded, answer 429 at once. That's better than making everyone wait until they give up.

## First example: a link shortener

**Needs:** create short links, redirect quickly, count clicks. Links never change. **Numbers:** 20 new links a second, 1,000 redirects a second, twice or three times that at peak.

- **Data:** `links(code PRIMARY KEY, url, owner_id, created_at)`. One query by primary key.
- **Code:** seven characters from 62 give 3.5 trillion possibilities. Choose them at random, and try again if the database's unique constraint objects. A running number would be simpler, but then everyone can guess all the links.
- **Redirect:** look in Redis, then in PostgreSQL. Links never change, so the cache is never wrong.
- **301 or 302?** Browsers remember a 301, which saves requests, and you lose the click counts. So 302.
- **Clicks:** don't write each one to the database straight away. Put them into a queue or a Redis stream, and add them up every few seconds. If the queue fails, redirects still work, and some clicks are lost. For this purpose, that's a fair trade.
- **Abuse:** someone will shorten links to phishing sites. Plan rate limits and a way to block links.

Two app copies, PostgreSQL with one standby, Redis. Done.

## Second example: notifications

**Needs:** services report events, and users get an email, a push message or an SMS, according to their settings. Nothing important may be lost, and nobody wants the same message twice.

```flow LR "Each channel fails on its own"
s[Services|shop, billing] -> api[Notification API|stores the request]
api -> q*[Queue per channel]
q -> e[Email worker]
q -> p[Push worker]
e -> x[Provider]
p -> x
e --> d~[Dead letters]
p --> d
```

- The request has an **idempotency key**. It's stored in the database together with an outbox entry, so it can't get lost between two systems.
- **One queue for each channel**, because a slow SMS provider mustn't hold up the emails. A separate queue for urgent messages, so that a newsletter to a million people doesn't delay a password reset.
- The worker checks the user's settings and quiet hours **just before sending**, and respects the provider's limit.
- If it crashes after sending and before saving, the message goes out twice. You can't rule that out completely. Most providers accept an idempotency key of their own, and that closes the gap.

## In an interview

Think aloud, and ask before you draw. Say "I'd begin with one database, since 20 writes a second are no problem". Nobody expects the perfect solution. They want to see whether you decide for reasons, whether you know the price, and how you respond when a requirement changes.

## Common mistakes

- **Designing for Google's scale.** Each part you add can fail, costs money and has to be understood by somebody.
- **Boxes without data.** If you can't write down the most important query, the design isn't finished.
- **"We'll just add a cache."** For which data, how long, and who deletes it?
- **Only the sunny day.** The interesting part starts with "and if that fails?"

## Summary

- First requirements and numbers, then parts.
- Start simple, find the bottleneck, change one thing.
- Every tool has a price. Name it.
- Choose consistency for each kind of data, and plan for failure on every arrow.

## References

- [The System Design Primer](https://github.com/donnemartin/system-design-primer), free and extensive
- [Amazon Builders' Library](https://aws.amazon.com/builders-library/): timeouts, retries, queues, written from experience
- [Azure: cloud design patterns](https://learn.microsoft.com/en-us/azure/architecture/patterns/), useful for any cloud
- *Designing Data-Intensive Applications* by Martin Kleppmann, the best book on the subject
