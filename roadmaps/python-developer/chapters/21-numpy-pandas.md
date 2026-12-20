---
title: NumPy, pandas and data analysis
article: Answering questions with a million rows
description: Arrays, vectorised maths, DataFrames, cleaning, joining, grouping and charts, plus when to use Polars or DuckDB in place of pandas.
phase: 4
level: intermediate
minutes: 900
requires: [files-apis-automation, sql-postgresql]
why: Python is the standard language for data because of these libraries. Even if you stay a backend developer, you'll be asked to explain an export, check an import or find out why the numbers don't match.
objectives:
  - "Replace loops over numbers with array operations"
  - "Load, inspect and clean a messy file"
  - "Join, group and reshape tables, and check the result"
  - "Draw a chart that makes one point clearly"
outcome: Given an unknown CSV and a business question, you can produce a checked answer and a chart in an afternoon.
topics: [NumPy, Broadcasting, Masks, pandas, DataFrames, Cleaning, Missing values, Merge, GroupBy, Pivot, Time series, Matplotlib, Polars, DuckDB, Jupyter]
related:
  - { to: "chapter:data-engineering", why: "The same work, as a pipeline that runs every night." }
  - { to: "chapter:machine-learning", why: "Models are trained on tables that were cleaned like this." }
versions: NumPy 2.5, pandas 3.1, Polars 2.2 and DuckDB 2.0
checked: 2026-12-20
exercise:
  title: Three answers from a real data set
  goal: "Pick a public data set with at least 100,000 rows, ask three questions you care about, and answer them in a notebook that someone else can run."
  steps:
    - "Choose a data set, for example from your city's open-data site, Our World in Data or Kaggle. Read its licence."
    - "Write down the three questions, and what you expect, before you look at the data."
    - "Look at it: size, types, missing values, duplicates, the smallest and largest values. Write down everything odd."
    - "Clean it in one function, and count the rows before and after each step."
    - "Answer each question with one table and one chart."
    - "Do one of them again with DuckDB and SQL. Compare the results and the time."
  expected: "A notebook that runs from top to bottom, three charts with a sentence each, and a list of the rows you removed and why."
  hints:
    - "Use “Restart and run all” before you share a notebook. Cells that ran in a different order hide errors."
    - "If a merge gives you more rows than you had, a key isn't unique. Use `validate=`."
  checklist:
    - "No loop over rows"
    - "You can explain every row that was dropped"
    - "Each chart has a title that states the finding, and labelled axes with units"
    - "pandas and DuckDB agree"
  challenge: "Turn the notebook into a small package with tests for the cleaning function."
---

## NumPy: numbers in blocks

A Python list of a million numbers is a million separate objects. A NumPy array is one block of memory with numbers of the same type, and the calculations run in compiled code. The rule is: **operate on the whole array, don't loop**.

```python title="arrays.py" run
import numpy as np

prices = np.array([[10.0, 12.0, 9.0],
                   [20.0, 18.0, 22.0]])           # 2 shops, 3 products
print(prices.shape, prices.mean(axis=0), prices.max(axis=1))

print(prices * 1.2)                               # every element
print(prices * np.array([1, 0.5, 2]))             # one factor for each column

print(prices[prices > 11])                        # a mask selects
print(np.where(prices > 15, "high", "low"))
```
```text
(2, 3) [15.  15.  15.5] [12. 22.]
[[12.  14.4 10.8]
 [24.  21.6 26.4]]
[[10.  6. 18.]
 [20.  9. 44.]]
[12. 20. 18. 22.]
[['low' 'low' 'low']
 ['high' 'high' 'high']]
```

- **`axis`** says which direction disappears. `axis=0` collapses the rows, which leaves one value per column.
- **Broadcasting** is what happens in the second multiplication. An array with a smaller shape is repeated to fit. It compares the shapes from the right, and each pair has to be equal or contain a 1.
- A **mask** is an array of true and false. Combine masks with `&` and `|`, and put each condition in brackets.

A slice such as `prices[0]` is a **view** of the same memory. Change it, and the original changes as well. Call `.copy()` when you don't want that.

For repeatable random numbers, use `rng = np.random.default_rng(42)`.

## pandas: tables with names

A **DataFrame** is a table. Each column is a **Series** with one type, and the rows have an index. Here's a small export with everything that usually goes wrong:

```python title="clean.py" run
import io

import pandas as pd

RAW = """order_id,customer,city,amount,ordered_at
1,Asha,Pune,"1,200.50",2026-11-03
2,ben ,berlin,80,2026-11-05
2,ben ,berlin,80,2026-11-05
3,Chen,,n/a,2026-11-21
4,Asha,PUNE,310,2026-12-02
5,Dana,Berlin,95.5,not a date
"""


def clean(raw: pd.DataFrame) -> pd.DataFrame:
    return (
        raw.drop_duplicates(subset="order_id")
        .assign(
            customer=lambda d: d["customer"].str.strip().str.title(),
            city=lambda d: d["city"].str.title().fillna("Unknown"),
            amount=lambda d: pd.to_numeric(d["amount"].str.replace(",", ""), errors="coerce"),
            ordered_at=lambda d: pd.to_datetime(d["ordered_at"], errors="coerce"),
        )
    )


raw = pd.read_csv(io.StringIO(RAW), dtype="str")
orders = clean(raw)
print(orders.to_string(index=False))
print(len(raw), "->", len(orders), "| missing:", orders.isna().sum().loc[lambda s: s > 0].to_dict())

if __name__ == "__main__":
    bad = orders[orders["amount"].isna() | orders["ordered_at"].isna()]
    print("look at orders", bad["order_id"].tolist())
```
```text
order_id customer    city  amount ordered_at
       1     Asha    Pune  1200.5 2026-11-03
       2      Ben  Berlin    80.0 2026-11-05
       3     Chen Unknown     NaN 2026-11-21
       4     Asha    Pune   310.0 2026-12-02
       5     Dana  Berlin    95.5        NaT
6 -> 5 | missing: {'amount': 1, 'ordered_at': 1}
look at orders ['3', '5']
```

The order of work is always the same: load everything as text, remove duplicates, tidy the text, convert the types, **count what couldn't be converted**. `errors="coerce"` turns nonsense into a missing value. Without the count afterwards, it would hide the problem instead of showing it.

When you meet a new file, start with `df.info()`, `df.describe()`, `df.sample(10)` and `df["city"].value_counts(dropna=False)`.

### Selecting

```python
orders.loc[orders["city"] == "Pune", ["customer", "amount"]]   # rows by condition, columns by name
orders.iloc[:5]                                                 # by position
orders.query("amount > 100 and city == 'Pune'")                 # the same idea as text
```

Change values with one single step: `orders.loc[mask, "city"] = "Pune"`. In two steps, `orders[mask]["city"] = …`, you change a copy and nothing happens to `orders`. Since pandas 3, that's always so.

### Joining and grouping

```python title="analyse.py" run
import pandas as pd

sales = pd.DataFrame({"day": pd.to_datetime(["2026-11-03", "2026-11-17", "2026-12-01", "2026-12-08", "2026-12-09"]),
                      "sku": ["pen", "book", "pen", "lamp", "pen"], "qty": [10, 1, 4, 1, 6]})
products = pd.DataFrame({"sku": ["pen", "book", "lamp"], "price": [1.5, 12.0, 35.0], "group": ["office", "media", "home"]})

full = sales.merge(products, on="sku", how="left", validate="many_to_one", indicator=True)
assert (full["_merge"] == "both").all(), "some products are unknown"
full["revenue"] = full["qty"] * full["price"]

summary = full.groupby("group").agg(orders=("sku", "size"), revenue=("revenue", "sum")).sort_values("revenue", ascending=False)
summary["share"] = (summary["revenue"] / summary["revenue"].sum()).round(2)
print(summary)

monthly = full.pivot_table(index=full["day"].dt.strftime("%Y-%m"), columns="group", values="revenue", aggfunc="sum", fill_value=0)
print(monthly)
```
```text
        orders  revenue  share
group                         
home         1     35.0   0.45
office       3     30.0   0.39
media        1     12.0   0.16
group    home  media  office
day                         
2026-11   0.0   12.0    15.0
2026-12  35.0    0.0    15.0
```

You know these ideas from SQL: `merge` is a join, `groupby` is `GROUP BY`, and `transform` is a window function. The arguments `validate` and `indicator` are worth typing every time. A key that appears twice silently doubles your revenue, and `validate` turns that into an error.

### Dates

With dates in the index, `df["revenue"].resample("W").sum()` gives weekly totals, and `.rolling(7).mean()` smooths out the weekend. Decide on one time zone, usually UTC, and convert only for display.

### Don't loop over rows

`for _, row in df.iterrows()` is hundreds of times slower than working with columns, and it's rarely needed. If a rule is complicated, `np.select` takes a list of conditions and a list of results. `df.apply(func, axis=1)` is only a loop with a nicer face.

## Charts

```python title="chart.py" run
import matplotlib

matplotlib.use("Agg")          # draw to a file, without a window
import matplotlib.pyplot as plt

weeks, orders = range(1, 9), [120, 125, 119, 131, 88, 84, 90, 86]

fig, ax = plt.subplots(figsize=(7, 3.5))
ax.plot(weeks, orders, color="#1f5f8b", linewidth=2)
ax.axvline(4.5, color="#c0392b", linestyle="--")
ax.annotate("new checkout", (4.6, 125), color="#c0392b")
ax.set(title="Orders fell by a third after the new checkout", xlabel="Week", ylabel="Orders", ylim=(0, 150))
ax.spines[["top", "right"]].set_visible(False)
fig.savefig("orders.png", dpi=150, bbox_inches="tight")
print("saved")
```
```text
saved
```

The title says what the reader should see, not "Orders over time". Use a line for time, bars for comparison, dots for the relationship between two numbers. Bars start at zero. Skip pie charts with more than three slices. `seaborn` and `plotly` are good next steps, the second one for interactive charts.

## Polars and DuckDB

pandas is what you'll find in most jobs and most tutorials. Two newer tools are often better for new work:

```python title="alternatives.py" run
import duckdb
import polars as pl

sales = pl.DataFrame({"city": ["Pune", "Berlin", "Pune", "Berlin"], "amount": [1200, 80, 310, 95]})

print(
    sales.lazy()
    .filter(pl.col("amount") > 90)
    .group_by("city")
    .agg(pl.col("amount").sum().alias("total"), pl.len().alias("orders"))
    .sort("total", descending=True)
    .collect()
    .rows()
)

print(duckdb.sql("SELECT city, SUM(amount) AS total FROM sales WHERE amount > 90 GROUP BY city ORDER BY total DESC").fetchall())
```
```text
[('Pune', 1510, 2), ('Berlin', 95, 1)]
[('Pune', 1510), ('Berlin', 95)]
```

- **Polars** uses all your processor cores, and plans the whole query before it starts. With `pl.scan_csv` or `scan_parquet`, it reads only the columns and rows it needs.
- **DuckDB** is a database inside your program, like SQLite, but built for analysis. It queries CSV and Parquet files directly, for example `SELECT … FROM 'sales/*.parquet'`, and also DataFrames, as you see here. For Polars tables it needs `pyarrow` installed.

Save intermediate results as **Parquet**, not CSV. It keeps the types, takes a fraction of the space, and loads much faster.

| Situation | Choose |
|---|---|
| Existing project, or a library that expects it | pandas |
| New code, large files, speed | Polars |
| You think in SQL, or the data is in files | DuckDB |
| Larger than one machine | Spark, or a data warehouse |

## Notebooks

Jupyter is excellent for exploring, and a poor home for lasting code. Once a cell works, move it into a function in a `.py` file, test it, and import it into the notebook. Remove the output before you commit, or the history fills up with pictures.

## Common mistakes

- **Believing the first number.** Compare the total with a source that you trust before you send it to anyone.
- **Filling missing values with zero by reflex.** Unknown isn't zero. It pulls down every average.
- **Ids read as numbers.** Postcodes lose their leading zero. Pass `dtype=str` for anything you don't calculate with.
- **Reporting an average only.** Look at the distribution. One large order can move the mean a long way, and the median stays put.

## Summary

- Think in columns and arrays, not in loops.
- Clean in one function, and count what you lose.
- Protect merges with `validate`.
- One chart, one message, said in the title.

## References

- [NumPy: the absolute basics](https://numpy.org/doc/stable/user/absolute_beginners.html)
- [10 minutes to pandas](https://pandas.pydata.org/docs/user_guide/10min.html) and [the user guide](https://pandas.pydata.org/docs/user_guide/index.html)
- [Polars user guide](https://docs.pola.rs/) and [DuckDB documentation](https://duckdb.org/docs/stable/)
- [Python for Data Analysis](https://wesmckinney.com/book/), by the author of pandas, free online
