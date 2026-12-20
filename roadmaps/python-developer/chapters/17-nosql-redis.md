---
title: NoSQL databases and Redis
article: Documents, keys and caches, and when a table is still better
description: MongoDB documents, Redis caching, counters, locks and rate limits, DynamoDB's key design, and a clear way to choose between them and SQL.
phase: 3
level: intermediate
minutes: 360
requires: [sql-postgresql, databases-async]
why: You can model data in tables. Some data has a different shape, some has to be read in under a millisecond, and some is written from all over the world. Each has a tool, and each tool takes something away in return.
objectives:
  - "Name the four kinds of NoSQL database, and one good use for each"
  - "Model data as documents, and decide what to embed"
  - "Speed up an API with a cache that doesn't serve wrong data"
  - "Build a rate limit and a lock with Redis"
outcome: You can add Redis to an API for a good reason, and argue for or against MongoDB in a given project.
topics: [Document databases, Key-value stores, Wide-column, Graph databases, MongoDB, Redis, Caching, Expiry, Invalidation, Rate limiting, DynamoDB, CAP]
related:
  - { to: "chapter:system-design", why: "Caches and copies of data as building blocks." }
  - { to: "chapter:aws-python", why: "DynamoDB in practice, from Python." }
versions: Redis 8, MongoDB 8, redis-py 8 and PyMongo 4
checked: 2026-12-20
exercise:
  title: Make one endpoint ten times faster
  goal: "Put a cache in front of a slow endpoint, prove that it helps, and prove that it never shows old data for long."
  steps:
    - "Start Redis with `docker run -p 6379:6379 redis:8`."
    - "Take an endpoint from your task API that counts or groups. Measure it with 50 requests."
    - "Cache the result for 60 seconds. Measure again, and log every hit and miss."
    - "Delete the cache entry whenever a task changes. Write a test that changes a task and reads at once."
    - "Add a limit of 20 requests per minute per user, with the answer 429 and a `Retry-After` header."
    - "Stop Redis while the API is running. Requests should become slower, but not fail."
  expected: "A cached response is much faster, a change is visible at once, and the API survives without Redis."
  hints:
    - "Include the user's id in the key. Otherwise one person sees another's numbers."
    - "Catch `redis.RedisError` in one place, and treat it as a miss."
  checklist:
    - "Every key has an expiry time"
    - "There's a test for “changed data is visible immediately”"
    - "You wrote down the hit rate, not just the speed"
  challenge: "Protect against a stampede: when a popular entry expires, only one request recalculates it."
---

"NoSQL" says only what these databases aren't. They have little in common with each other, so the label matters less than the kind:

| Kind | Looks like | Good for | Examples |
|---|---|---|---|
| Key-value | A giant dictionary | Caches, sessions, counters | Redis, Valkey, DynamoDB |
| Document | JSON objects in collections | Data that's read as a whole, with a varying shape | MongoDB, Firestore |
| Wide-column | Rows found by a carefully chosen key | Enormous write volumes, time series | Cassandra, ScyllaDB |
| Graph | Nodes and connections | Many hops: friends of friends, fraud | Neo4j |

There's also the **vector** database, which finds things with a similar meaning. [The RAG chapter](chapter:rag) covers it.

## Start with PostgreSQL

For a new application, PostgreSQL is nearly always the right first choice. It handles JSON, full-text search and vectors too, and you know how to query it. Add a second database when you can finish this sentence with a measurement: "PostgreSQL can't do this, because…". Each additional one has to be backed up, updated, secured and understood.

What you give up varies: joins, constraints, transactions over several items, or simply the freedom to ask questions you didn't plan for.

## Documents with MongoDB

A document keeps together what's read together:

```python title="documents.py" run
import mongomock               # a stand-in that runs in memory; the real one is pymongo.MongoClient

db = mongomock.MongoClient().shop
db.orders.insert_many([
    {"_id": 1, "customer": {"name": "Asha", "city": "Pune"}, "status": "paid",
     "lines": [{"sku": "pen", "qty": 10, "cents": 150}, {"sku": "book", "qty": 1, "cents": 1200}]},
    {"_id": 2, "customer": {"name": "Ben", "city": "Berlin"}, "status": "new",
     "lines": [{"sku": "pen", "qty": 4, "cents": 150}], "gift_note": "Happy birthday"},
])

print([o["_id"] for o in db.orders.find({"lines.sku": "pen", "customer.city": "Berlin"})])

db.orders.update_one({"_id": 2, "status": "new"}, {"$set": {"status": "paid"}, "$push": {"lines": {"sku": "lamp", "qty": 1, "cents": 3500}}})
print(db.orders.find_one({"_id": 2}, {"_id": 0, "status": 1, "lines.sku": 1}))

totals = db.orders.aggregate([
    {"$unwind": "$lines"},
    {"$group": {"_id": "$lines.sku", "sold": {"$sum": "$lines.qty"}}},
    {"$sort": {"sold": -1, "_id": 1}},
])
print([(t["_id"], t["sold"]) for t in totals])
```
```text
[2]
{'status': 'paid', 'lines': [{'sku': 'pen'}, {'sku': 'lamp'}]}
[('pen', 14), ('book', 1), ('lamp', 1)]
```

One read returns the complete order, with no join. The second order has an extra field, and nobody had to change a table.

**Embed or refer?** That's the main decision:

- **Embed** what belongs to the parent, is read with it and stays small. The lines of an order.
- **Refer** by id to what's shared, changes on its own or grows without limit. The comments on a popular article would make the document larger and larger, and MongoDB stops at 16 MB.

"No schema" isn't true, by the way. Without a schema in the database, it lives in your code, scattered over every place that reads. Validate with Pydantic on the way in and out, and use MongoDB's own schema validation for important collections.

Notice the filter in `update_one`. It includes `"status": "new"`, so the change only happens if the order is still new. Changing one document is atomic. Use this before you reach for transactions over several documents.

## Redis: fast, in memory

Redis keeps everything in memory and answers in well under a millisecond. It's more than a dictionary: it has lists, sets, sorted sets, streams and counters, and each command is atomic.

### A cache

```flow LR "Cache-aside: look in the cache, then in the database"
app*[Your API] -> r+[Redis]: 1. have it?
app -> db[PostgreSQL]: 2. if not, ask
app --> r: 3. keep it for 60 s
```

```python title="cache.py" run
import json
from collections.abc import Callable

import fakeredis               # in memory; the real one is redis.Redis(host="localhost")

r = fakeredis.FakeRedis(decode_responses=True)


def cached(key: str, seconds: int, load: Callable[[], object]) -> object:
    if (hit := r.get(key)) is not None:
        print("hit")
        return json.loads(hit)
    print("miss")
    value = load()
    r.set(key, json.dumps(value), ex=seconds)
    return value


def open_tasks() -> dict:
    return {"open": 12}        # stands in for a slow query


print(cached("stats:user:7", 60, open_tasks))
print(cached("stats:user:7", 60, open_tasks))
r.delete("stats:user:7")       # a task changed
print(cached("stats:user:7", 60, open_tasks), "| expires in", r.ttl("stats:user:7"))
```
```text
miss
{'open': 12}
hit
{'open': 12}
miss
{'open': 12} | expires in 60
```

The easy part is storing. The hard part is knowing when the stored value is wrong. Use both protections: delete the key when the data changes, **and** give it an expiry time, for the day when you forget one place that changes it.

A few rules that prevent real incidents:

- **Put everything that affects the result in the key:** the user, the language, the page, a version number for the format.
- **The cache may vanish at any time.** The app must work without it, only slower. Data that exists only in Redis is data you're prepared to lose, unless you've set up persistence on purpose.
- **Set a memory limit** and an eviction policy such as `allkeys-lru`, so that old entries make way.
- **Measure the hit rate.** A cache with a 5% hit rate is just extra work.

### A rate limit

```python title="limits.py" run
import fakeredis

r = fakeredis.FakeRedis()


def allowed(user: str, limit: int, seconds: int, now: int) -> bool:
    key = f"rate:{user}:{now // seconds}"          # a new key for each window of time
    with r.pipeline() as pipe:
        pipe.incr(key)
        pipe.expire(key, seconds * 2)
        count, _ = pipe.execute()
    return count <= limit


print([allowed("asha", 3, 60, now=1000) for _ in range(5)], allowed("ben", 3, 60, now=1000), allowed("asha", 3, 60, now=1080))
```
```text
[True, True, True, False, False] True True
```

`INCR` is atomic, so this works with ten API servers at once. A count in a Python variable wouldn't, because each process has its own. This simple version lets through up to twice the limit around the edge of a window. A sliding window in a sorted set is more exact.

### Other good uses

- **Sessions**, with an expiry time.
- **Leaderboards**, with a sorted set: `ZINCRBY` and `ZREVRANGE`.
- **A short lock**: `SET lock:report <random value> NX EX 30` succeeds for only one process. Delete it only if the value is still yours. Don't use it where a mistake costs money. The holder can be slower than the expiry time, so let the database guard those cases with a constraint.
- **A queue**, as in [the messaging chapter](chapter:integrations-messaging).

Valkey is an open-source fork of Redis that speaks the same protocol. Your Python code works with either.

## DynamoDB: design the questions first

Amazon's DynamoDB stays fast at any size, and there's no server to look after. In return, you can only look things up efficiently by **partition key** and, within it, by a **sort key**. So the design runs the other way round from SQL: list every question your app will ask, then build keys that answer them.

| PK | SK | Holds |
|---|---|---|
| `USER#7` | `PROFILE` | Name, email |
| `USER#7` | `ORDER#2026-12-01#3` | One order |
| `USER#7` | `ORDER#2026-12-05#4` | One order |

"All orders of user 7 in December" is one query on a range of sort keys. "All orders over 50 euros" is a scan of the whole table, unless you planned an index for it. That's great for a known, stable set of questions, and painful for reports.

## Consistency

When data is copied to several machines, and the connection between them breaks, a system must choose: refuse to answer, or answer with data that may be old. That's the **CAP** theorem in one sentence. Many NoSQL databases favour answering, and catch up later: **eventual consistency**. A like counter can live with that, and a bank balance can't. Find out which one your database does, and which setting changes it.

## Common mistakes

- **MongoDB because the project uses JSON.** PostgreSQL's `jsonb` does that too. Choose by the questions you'll ask.
- **Relations rebuilt by hand.** If you join collections in Python all day, the data is relational.
- **A cache without an expiry time.** Wrong data stays for ever, and "have you tried flushing Redis?" becomes a habit.
- **`KEYS *` in production.** It blocks Redis while it looks at every key. Use `SCAN`.
- **No password, open to the internet.** Databases like this are found and emptied within hours. Bind to a private network and turn on authentication.

## Summary

- Choose by the shape of the data and the questions, not by fashion.
- Documents: embed what's read together and stays small.
- A cache needs a complete key, an expiry time and deletion on change.
- Redis commands are atomic, which makes counters and limits easy.

## References

- [Redis documentation](https://redis.io/docs/latest/) and [redis-py](https://redis.readthedocs.io/en/stable/)
- [MongoDB data modelling](https://www.mongodb.com/docs/manual/data-modeling/) and [PyMongo](https://pymongo.readthedocs.io/en/stable/)
- [DynamoDB developer guide](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/Introduction.html)
