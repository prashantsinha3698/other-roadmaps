---
title: SQL and PostgreSQL
article: Asking a database good questions, and designing tables that last
description: Joins, grouping, window functions, table design, constraints, indexes, query plans, transactions and locks, practised with SQL you can run.
phase: 3
level: intermediate
minutes: 900
requires: [data-structures, files-apis-automation]
why: SQL is older than Python and will outlive most frameworks. An ORM writes the easy queries for you, and you still need to understand them when one takes 40 seconds.
objectives:
  - "Write joins, groups, subqueries and window functions"
  - "Design tables with the right keys, types and constraints"
  - "Read a query plan, and add an index that helps"
  - "Explain what a transaction protects you from, and what it doesn't"
outcome: You can design a small schema, answer business questions with one query each, and say why a query is slow.
topics: [SELECT, Joins, GROUP BY, CTE, Window functions, Normalisation, Keys, Constraints, Indexes, EXPLAIN, Transactions, Isolation, Locks, JSONB, Backups]
related:
  - { to: "chapter:databases-async", why: "The same database from Python, through SQLAlchemy." }
  - { to: "chapter:nosql-redis", why: "When a table isn't the right shape." }
versions: SQL runs on SQLite as shown; PostgreSQL 18 or newer for the rest
checked: 2026-12-20
exercise:
  title: A shop database, and twelve questions
  goal: "Design a schema for a small shop, fill it with data, answer twelve questions in SQL, and make the slowest one fast."
  steps:
    - "Draw tables for customers, products, orders and order lines. Decide the keys and what may be empty."
    - "Start PostgreSQL with Docker, or use a free hosted one. Create the tables, with constraints that make nonsense impossible."
    - "Generate 1,000 customers and 200,000 orders with a Python script and `COPY`."
    - "Answer twelve questions, such as: best customer per month, products never sold, days with no orders, share of each category, orders that are bigger than the customer's average."
    - "Run `EXPLAIN (ANALYZE, BUFFERS)` on the slowest. Add one index. Compare."
  expected: "Twelve `.sql` files with the question as a comment, and a short note with the plan before and after the index."
  hints:
    - "“Never” and “without” mostly mean `NOT EXISTS`, or a `LEFT JOIN` that looks for `NULL`."
    - "“Best per group” means a window function."
  checklist:
    - "The database refuses a negative quantity, and an order for a customer who doesn't exist"
    - "Prices are stored on the order line, so old orders don't change when a price does"
    - "You can explain each line of one query plan"
  challenge: "Delete the index, then reproduce a lost update from two `psql` windows and prevent it with `SELECT … FOR UPDATE`."
---

A spreadsheet stops working when two people edit it, when it has a million rows, or when one wrong cell ruins a total. A relational database solves all three, and SQL is how you talk to it.

You describe **what** you want, not how to get it. The database decides which index to use and in which order to read. That's unusual for programmers, and it's the reason a well-written query can beat a page of Python.

## A small world to query

All examples in this section use the same four tables:

```python title="shop.py"
import sqlite3


def connect() -> sqlite3.Connection:
    db = sqlite3.connect(":memory:")
    db.execute("PRAGMA foreign_keys = ON")
    db.executescript("""
        CREATE TABLE customer (id INTEGER PRIMARY KEY, name TEXT NOT NULL, city TEXT);
        CREATE TABLE product  (id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE, cents INTEGER NOT NULL CHECK (cents >= 0));
        CREATE TABLE orders   (id INTEGER PRIMARY KEY, customer_id INTEGER NOT NULL REFERENCES customer(id), day TEXT NOT NULL);
        CREATE TABLE line     (order_id INTEGER REFERENCES orders(id), product_id INTEGER REFERENCES product(id),
                               qty INTEGER NOT NULL CHECK (qty > 0), cents INTEGER NOT NULL, PRIMARY KEY (order_id, product_id));
        INSERT INTO customer VALUES (1,'Asha','Pune'), (2,'Ben','Berlin'), (3,'Chen',NULL);
        INSERT INTO product  VALUES (1,'pen',150), (2,'book',1200), (3,'lamp',3500);
        INSERT INTO orders   VALUES (1,1,'2026-11-03'), (2,1,'2026-11-20'), (3,2,'2026-12-01'), (4,1,'2026-12-05');
        INSERT INTO line     VALUES (1,1,10,150), (1,2,1,1200), (2,2,2,1100), (3,1,4,150), (4,1,2,150);
    """)
    return db


def show(sql: str, *values: object) -> None:
    for row in connect().execute(sql, values):
        print(row)
```

## Joins

A join puts rows from two tables side by side where a condition is true.

```python title="joins.py" run
from shop import show

print("spent per customer")
show("""
    SELECT c.name, COUNT(DISTINCT o.id) AS orders, COALESCE(SUM(l.qty * l.cents), 0) AS cents
    FROM customer c
    LEFT JOIN orders o ON o.customer_id = c.id
    LEFT JOIN line l   ON l.order_id = o.id
    GROUP BY c.id, c.name
    ORDER BY cents DESC
""")

print("never sold")
show("SELECT p.name FROM product p WHERE NOT EXISTS (SELECT 1 FROM line l WHERE l.product_id = p.id)")
```
```text
spent per customer
('Asha', 3, 5200)
('Ben', 1, 600)
('Chen', 0, 0)
never sold
('lamp',)
```

- **`JOIN`** keeps only rows with a match on both sides. With it, Chen would be missing from the result.
- **`LEFT JOIN`** keeps every row on the left, and fills the gaps with `NULL`.

Choosing the wrong one is the commonest mistake in reporting, because the result looks fine and customers are silently missing.

Watch out for rows that multiply. An order with three lines appears three times after the join, so `COUNT(*)` counts lines. `COUNT(DISTINCT o.id)` counts orders.

### NULL isn't a value

`NULL` means "unknown". `NULL = NULL` isn't true, it's unknown as well. So `WHERE city <> 'Pune'` leaves out Chen, whose city nobody knows. Use `IS NULL`, and `COALESCE` for a replacement value. Be wary of `NOT IN (SELECT …)`: if that list contains a single `NULL`, the result is always empty. `NOT EXISTS` doesn't have the problem.

## Grouping, and filtering groups

`WHERE` filters rows before they're grouped. `HAVING` filters the groups afterwards. A **common table expression**, with the keyword `WITH`, gives a step a name, so that a long query reads from top to bottom:

```python title="groups.py" run
from shop import show

show("""
    WITH order_total AS (
        SELECT o.id, o.customer_id, substr(o.day, 1, 7) AS month, SUM(l.qty * l.cents) AS cents
        FROM orders o JOIN line l ON l.order_id = o.id
        GROUP BY o.id
    )
    SELECT month, COUNT(*) AS orders, SUM(cents) AS cents
    FROM order_total
    WHERE cents > 200
    GROUP BY month
    HAVING COUNT(*) >= 2
""")
```
```text
('2026-11', 2, 4900)
('2026-12', 2, 900)
```

## Window functions: compare a row with its neighbours

`GROUP BY` folds many rows into one. A window function calculates over a group and **keeps every row**. It answers the questions that people ask most: ranking, running totals, change since last time, best per group.

```python title="windows.py" run
from shop import show

show("""
    WITH order_total AS (
        SELECT o.id, c.name, o.day, SUM(l.qty * l.cents) AS cents
        FROM orders o JOIN customer c ON c.id = o.customer_id JOIN line l ON l.order_id = o.id
        GROUP BY o.id
    )
    SELECT name, day, cents,
           SUM(cents)   OVER (PARTITION BY name ORDER BY day)        AS running,
           RANK()       OVER (PARTITION BY name ORDER BY cents DESC) AS place,
           cents - LAG(cents) OVER (PARTITION BY name ORDER BY day)  AS change
    FROM order_total
    ORDER BY name, day
""")
```
```text
('Asha', '2026-11-03', 2700, 2700, 1, None)
('Asha', '2026-11-20', 2200, 4900, 2, -500)
('Asha', '2026-12-05', 300, 5200, 3, -1900)
('Ben', '2026-12-01', 600, 600, 1, None)
```

`PARTITION BY` says which rows belong together, and `ORDER BY` in which order to go through them. For the best order of each customer, wrap this in another `WITH` and keep `place = 1`. If you learn one advanced thing in SQL, learn this one.

## Designing tables

Four rules cover most of it:

1. **One fact in one place.** A customer's city belongs in `customer`, not on every order. If it's stored twice, it will sooner or later be stored differently.
2. **Every table has a primary key.** A generated number or a UUID. Email addresses change, so they make poor keys.
3. **Many-to-many needs a table in between.** Orders contain many products, and products appear in many orders, hence `line`.
4. **Store what was true then.** The price goes on the order line. A price change next week mustn't rewrite last year's invoices.

Splitting data like this is called **normalisation**. Sometimes you store a calculated total as well, for speed. Do it deliberately, and decide what keeps it correct.

### Constraints are your last defence

`NOT NULL`, `UNIQUE`, `CHECK` and foreign keys hold for every program, every script and every person who connects. Your Python validation holds for one of them.

```python title="constraints.py" run
import sqlite3

from shop import connect

db = connect()
for sql in ("INSERT INTO line VALUES (4, 2, -1, 1200)", "INSERT INTO orders VALUES (9, 77, '2026-12-20')", "INSERT INTO product VALUES (4, 'pen', 99)"):
    try:
        db.execute(sql)
    except sqlite3.IntegrityError as error:
        print(error)
```
```text
CHECK constraint failed: qty > 0
FOREIGN KEY constraint failed
UNIQUE constraint failed: product.name
```

### Types in PostgreSQL

| For | Use | Not |
|---|---|---|
| Money | `numeric(12,2)`, or whole cents in `bigint` | `real` or `double precision` |
| A moment in time | `timestamptz` | `timestamp`, which forgets the time zone |
| Text | `text` | `varchar(255)` out of habit |
| A generated key | `bigint GENERATED ALWAYS AS IDENTITY`, or `uuid` | `serial`, the older way |
| Data whose shape varies | `jsonb` | One more column for each idea |

`jsonb` is handy for settings or for the raw answer of an API. Columns that you filter by every day should be real columns.

## Indexes

Without an index, finding a row means reading the whole table. An index is a sorted copy of one or more columns that points back to the rows, like the index of a book.

```python title="plans.py" run
from shop import connect

db = connect()
query = "SELECT * FROM orders WHERE customer_id = 1 AND day >= '2026-12-01'"


def plan() -> str:
    return db.execute("EXPLAIN QUERY PLAN " + query).fetchone()[3]


print(plan())
db.execute("CREATE INDEX orders_by_customer ON orders (customer_id, day)")
print(plan())
```
```text
SCAN orders
SEARCH orders USING COVERING INDEX orders_by_customer (customer_id=? AND day>?)
```

`SCAN` reads everything and `SEARCH` jumps to the place. In PostgreSQL, the same words are `Seq Scan` and `Index Scan`, and you see them with:

```sql
EXPLAIN (ANALYZE, BUFFERS)
SELECT * FROM orders WHERE customer_id = 1 AND day >= '2026-12-01';
```

Read the plan from the inside out. Look for the step with the most time, and for a large gap between the **estimated** and the **actual** number of rows. A large gap means that the database has wrong expectations, and `ANALYZE orders` refreshes them.

- Index the columns in your `WHERE`, `JOIN` and `ORDER BY`, starting with the query that hurts. PostgreSQL doesn't index foreign keys on its own.
- In an index on two columns, the order counts. `(customer_id, day)` helps with "this customer" and "this customer since December", but not with "everyone since December".
- A function around a column disables the index. `WHERE lower(email) = …` needs an index on `lower(email)`.
- Each index makes every write a little slower. Don't add ten in case they help.

## Transactions and what they don't do

A transaction makes several changes count as one: all or nothing. The letters **ACID** stand for atomic, consistent, isolated and durable.

The surprise is the I. By default, PostgreSQL uses **read committed**: each statement sees what was committed when it started. Two transactions can both read "1 ticket left", and both sell it. You have three ways out:

```sql
-- 1. Do the check and the change in one statement, then look at how many rows changed
UPDATE ticket SET left_over = left_over - 1 WHERE id = 5 AND left_over > 0;

-- 2. Lock the row while you decide
SELECT left_over FROM ticket WHERE id = 5 FOR UPDATE;

-- 3. Let the database detect the conflict, and try again on an error
SET TRANSACTION ISOLATION LEVEL SERIALIZABLE;
```

Prefer the first. It's the shortest, and there's nothing to forget. Two transactions that lock the same rows in a different order can block each other. PostgreSQL notices this **deadlock** and cancels one, so be ready to repeat it.

## Looking after it

- **Connections are expensive.** Each uses memory on the server. Use a pool in your app, and PgBouncer when many apps share a database.
- **Back up automatically, and practise restoring.** A backup that nobody has ever restored is a hope.
- **Give each app its own user** with only the rights it needs. An app that never drops tables shouldn't be allowed to.
- **Change big tables with care.** `CREATE INDEX CONCURRENTLY` doesn't block writes. Plain `CREATE INDEX` does.

## Common mistakes

- **`SELECT *` in application code.** You fetch columns you don't need, and a new column can break the code.
- **A query inside a loop.** One join replaces a thousand round trips.
- **Paging with a large `OFFSET`.** The database still reads all the skipped rows. Remember the last id and write `WHERE id > :last ORDER BY id LIMIT 20`.
- **`UPDATE` without `WHERE`.** Write the `WHERE` first. Try it as a `SELECT`. Work in a transaction when you do it by hand.

## Summary

- Pick `LEFT JOIN` when rows without a match matter.
- Window functions answer "per group" and "compared with the previous" questions.
- Put rules into the database as constraints.
- Look at the plan before you add an index, and again afterwards.

## References

- [PostgreSQL tutorial](https://www.postgresql.org/docs/current/tutorial.html) and [using EXPLAIN](https://www.postgresql.org/docs/current/using-explain.html)
- [Use The Index, Luke](https://use-the-index-luke.com/): the best explanation of indexes
- [PostgreSQL exercises](https://pgexercises.com/): practice in the browser
- [Don't Do This](https://wiki.postgresql.org/wiki/Don%27t_Do_This), from the PostgreSQL wiki
