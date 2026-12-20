---
title: Data engineering and pipelines
article: Moving data every night without anyone noticing
description: Extract, transform and load with safe re-runs, data quality checks, Parquet, scheduling with Airflow, dbt, and where Spark and warehouses fit in.
phase: 4
level: advanced
minutes: 480
requires: [sql-postgresql, numpy-pandas, integrations-messaging]
why: A script that cleans one file is useful once. A pipeline that does it every night, notices bad data and can be repeated is a job title, and a well-paid one.
objectives:
  - "Build a pipeline that can be re-run for any day without harm"
  - "Check data before it reaches a report"
  - "Describe tasks and their order in a scheduler"
  - "Say what belongs in a database, a warehouse and a data lake"
outcome: Your nightly job can fail at two in the morning, and all you do is press “run again” after breakfast.
topics: [ETL and ELT, Idempotent loads, Partitions, Parquet, Data quality, Backfills, Airflow, dbt, Star schema, Data warehouses, Spark, Streaming, Change data capture]
related:
  - { to: "chapter:trees-graphs-dp", why: "A pipeline is a graph, run in topological order." }
  - { to: "project:data-service", why: "The service that takes in files. Here you feed it automatically." }
versions: DuckDB 2.0, Polars 2.2; Airflow 3 for the scheduler
checked: 2026-12-20
exercise:
  title: A nightly pipeline with an alarm
  goal: "Fetch data from a public API each day, check it, store it by date and build a summary table, so that any day can be repeated."
  steps:
    - "Choose an API with daily data, such as weather, exchange rates or air quality."
    - "Write three commands that take a date: `extract`, `transform`, `load`. Keep the raw answer unchanged on disk."
    - "Add at least four checks, for example row count, missing values, allowed range and duplicates. A failed check stops the load."
    - "Fill in the last 60 days with one command. Then run the same 60 days again."
    - "Describe it as an Airflow DAG, or schedule it with GitHub Actions if you'd like less to look after."
    - "Break it: change a field name in a raw file. Make sure that you're told."
  expected: "The second run of the 60 days changes nothing. The broken file stops only its own day, with a message that says what's wrong."
  hints:
    - "Delete and insert one day in a single transaction. That makes the load repeatable."
    - "Pass the date in. A pipeline that calls `date.today()` can't repeat yesterday."
  checklist:
    - "Every step can be run by itself"
    - "Row counts before and after are logged"
    - "The raw data is enough to rebuild everything"
  challenge: "Add a dashboard with Streamlit or Metabase on top of the summary table."
---

## Three stages, kept apart

```flow LR "Raw data stays as it arrived, so everything can be rebuilt"
src[Sources|APIs, databases, files] -> raw~[Raw|exactly as received]
raw -> clean*[Clean|typed and checked]
clean -> mart+[Reports|answers for people]
clean --> bad[Set aside|rows that failed]
```

**ETL** means extract, transform, load. Today the order is often **ELT**: load the raw data first, and transform it with SQL inside the warehouse. Either way, keep the raw data unchanged. When you find a mistake in a rule next month, you can work everything out again, and you don't have to ask the source for data that it may have deleted.

## The one property that matters

A pipeline will fail. The network is down, the disk is full, someone renamed a column. So it must be **safe to repeat**, for one day or for a hundred.

```python title="pipeline.py" run
import io
from datetime import date, timedelta

import duckdb
import polars as pl

db = duckdb.connect()
db.execute("CREATE TABLE sales (day DATE, sku TEXT, qty INTEGER, cents INTEGER)")


def extract(day: date) -> str:
    """Stands in for an API. The 3rd of December is broken."""
    if day.day == 3:
        return "sku,qty,cents\npen,-4,150\n,2,1200\n"
    return f"sku,qty,cents\npen,{day.day},150\nbook,1,1200\n"


def check(rows: pl.DataFrame) -> list[str]:
    problems = []
    if rows.height == 0:
        problems.append("no rows")
    if missing := rows["sku"].null_count():
        problems.append(f"{missing} without sku")
    if negative := rows.filter(pl.col("qty") <= 0).height:
        problems.append(f"{negative} with qty <= 0")
    if rows.height != rows.unique(subset="sku").height:
        problems.append("duplicate sku")
    return problems


def load(day: date, rows: pl.DataFrame) -> None:
    db.execute("BEGIN")
    db.execute("DELETE FROM sales WHERE day = ?", [day])            # replace the day, never add to it
    db.executemany("INSERT INTO sales VALUES (?, ?, ?, ?)", [(day, *row) for row in rows.rows()])
    db.execute("COMMIT")


def run(day: date) -> str:
    rows = pl.read_csv(io.StringIO(extract(day)))
    if problems := check(rows):
        return f"{day} stopped: {'; '.join(problems)}"
    load(day, rows)
    return f"{day} loaded {rows.height} rows"


days = [date(2026, 12, 1) + timedelta(days=n) for n in range(4)]
for day in days:
    print(run(day))
for day in days:
    run(day)                                                        # the whole thing again
print(db.execute("SELECT COUNT(*), SUM(qty) FROM sales").fetchone())
```
```text
2026-12-01 loaded 2 rows
2026-12-02 loaded 2 rows
2026-12-03 stopped: 1 without sku; 1 with qty <= 0
2026-12-04 loaded 2 rows
(6, 10)
```

Four habits are hiding in there:

- **The date is an argument.** So you can run any day, and repeat a whole month with a loop. That's called a **backfill**.
- **Replace, don't append.** Deleting and inserting in one transaction gives the same result however often you run it.
- **Check before loading.** Yesterday's figures are better than wrong figures.
- **One bad day doesn't stop the others.** But it has to be visible.

## Data quality

A crash is the good kind of failure, because you notice it. The bad kind is a file that arrives half empty and gets loaded without complaint. Check at least:

| Check | Catches |
|---|---|
| Is the number of rows close to normal? | Incomplete files |
| Are required columns filled in? | Changes at the source |
| Are keys unique? | Double deliveries |
| Are values in a sensible range? | Wrong units, a shifted column |
| How old is the newest row? | A job that stopped quietly last week |

Libraries such as **Pandera** and **Great Expectations** describe these as rules. Agree with whoever sends the data on what it looks like. A written **data contract** prevents more trouble than any tool.

## Files: Parquet and partitions

Parquet stores data **column by column**, with types, compressed. A query that needs two of fifty columns reads only those two.

```python title="lake.py" run
from pathlib import Path

import duckdb
import polars as pl

rows = pl.DataFrame({"day": ["2026-12-01", "2026-12-01", "2026-12-02"], "sku": ["pen", "book", "pen"], "qty": [10, 1, 4]})
duckdb.register("rows", rows.to_arrow())
duckdb.sql("COPY rows TO 'lake' (FORMAT parquet, PARTITION_BY (day))")

print(sorted(p.parent.name for p in Path("lake").rglob("*.parquet")))
print(duckdb.sql("SELECT sku, qty FROM read_parquet('lake/**/*.parquet', hive_partitioning = true) WHERE day = '2026-12-02'").fetchall())
```
```text
['day=2026-12-01', 'day=2026-12-02']
[('pen', 4)]
```

The folders are named after the day, so a question about one day opens one folder. That's a **partition**. Choose the column that nearly every query filters by, and avoid thousands of tiny files. **Iceberg** and **Delta Lake** add transactions and table changes on top of such files.

## Arranging data for questions

An application's database is arranged for changes: one fact in one place. A reporting database is arranged for reading. The usual form is the **star schema**: a large **fact table** in the middle with events and numbers (one row per order line), surrounded by **dimension tables** that describe them (customer, product, date).

Write down what one row means, for example "one product in one order". This is the **grain**, and mixing two of them in a table is the most common reason for wrong totals.

## Scheduling

Cron starts things at a time. It doesn't know that step 2 has to wait for step 1, it doesn't retry, and it doesn't show you what happened last Tuesday. An **orchestrator** does. Airflow is the most widely used:

```python title="dags/sales.py"
from datetime import datetime, timedelta

from airflow.sdk import dag, task


@dag(schedule="0 3 * * *", start_date=datetime(2026, 12, 1), catchup=True, max_active_runs=2,
     default_args={"retries": 3, "retry_delay": timedelta(minutes=10)})
def sales():
    @task
    def extract(ds: str) -> str:
        return fetch_and_store(ds)          # returns a path, not the data

    @task
    def load(path: str, ds: str) -> None:
        check_and_replace_day(path, ds)

    load(extract())


sales()
```

`ds` is the logical date of the run, so a repeated run on Friday for Tuesday gets Tuesday's date. `catchup=True` fills in the days since the start date. Pass **paths** between tasks and not data, because what tasks return is kept in Airflow's own database.

Airflow is a system that needs looking after. For three daily jobs, GitHub Actions or cron with good logging is enough. **Dagster** and **Prefect** are modern alternatives that feel more like ordinary Python.

## dbt: transformations as SQL in Git

With **dbt**, each table is a `SELECT` statement in a file. dbt works out the order, builds the tables, runs tests on them and writes documentation. It brought code review and testing to analysts, and it's asked for in a great many job ads. If you can write SQL and use Git, you can learn it in a weekend.

## Warehouses, lakes and Spark

- A **data warehouse** (Snowflake, BigQuery, Redshift, Databricks SQL) is a database built for analysing billions of rows. You pay for what you scan, so `SELECT *` costs real money.
- A **data lake** is files in cheap storage, such as Parquet on S3.
- **Spark** spreads the work over many machines. PySpark looks similar to Polars. You need it when the data no longer fits on one machine, and one machine today handles hundreds of gigabytes. Ask first whether Polars or DuckDB would do.

## Streaming

If someone has to react within seconds, as with fraud or sensor data, a nightly batch is too slow. Events then flow through Kafka, and a program such as Flink or Spark processes them all the time. **Change data capture** reads the log of a database and turns each change into an event.

It's much harder to build, test and repeat than a batch. Ask what decision will be made faster. "Every 15 minutes" is often the best answer.

## Common mistakes

- **Appending without deleting.** The second run doubles the figures.
- **`SELECT` from the live application database for reports.** Use a read replica, or an export at night.
- **Local time.** On the day the clocks change, one hour is missing or appears twice. Store UTC.
- **An alarm for everything.** After a week, nobody reads them. Alert on what somebody has to do something about.

## Summary

- Keep the raw data, and make each step repeatable for one date.
- Check first, then load. Make failures loud.
- Parquet, partitioned by date, is a good default for files.
- Choose the smallest tool that does the job. Schedulers and clusters need care.

## References

- [Airflow tutorial](https://airflow.apache.org/docs/apache-airflow/stable/tutorial/index.html)
- [dbt documentation](https://docs.getdbt.com/docs/introduction)
- [Data Engineering Zoomcamp](https://github.com/DataTalksClub/data-engineering-zoomcamp): a free course with projects
- [DuckDB: Parquet and partitions](https://duckdb.org/docs/stable/data/partitioning/hive_partitioning)
