---
title: Data structures and algorithms
article: Python data structures every developer should understand
description: When to use a list, dict, set or tuple, how to tell that code will be slow before you run it, and the patterns behind common interview problems.
phase: 1
level: beginner
minutes: 300
requires: [fundamentals]
why: Picking the right container often turns a slow, long function into a fast, short one. It's also what technical interviews test first.
objectives:
  - "Choose between a list, tuple, set and dictionary, and say why"
  - "Estimate time and memory cost with Big-O"
  - "Use a stack and a queue for the problems they fit"
  - "Solve lookup, sorting and recursion problems without brute force"
outcome: You can look at a nested loop and say whether it will still work with a million rows.
topics: [Lists, Tuples, Sets, Dictionaries, Strings, Stacks, Queues, Searching, Sorting, Recursion, Time complexity, Space complexity, Big-O notation, Interview problems]
related:
  - { to: "chapter:ai-automation", why: "Retrieval for AI apps is a searching problem with a new way of comparing." }
checked: 2026-12-15
exercise:
  title: Find the suspicious logins
  goal: "From a list of `(user, ip, minute)` records, report which users logged in from more than one IP, and who made 3 or more attempts within 5 minutes."
  steps:
    - "Make up about 15 records by hand, including at least one user for each case and one normal user."
    - "Build a dictionary from user to the **set** of IPs they used, in one pass."
    - "For the second report, group the minutes by user, sort them, and look at each run of three."
    - "Write down the Big-O of each function in its docstring."
  expected: "Two short lists of user names, in alphabetical order, each produced without a loop inside a loop over all records."
  hints:
    - "`collections.defaultdict(set)` saves you from checking whether the key exists."
    - "In a sorted list, three attempts fit in 5 minutes if `minutes[i + 2] - minutes[i] <= 5`."
  checklist:
    - "Neither function compares every record with every other record"
    - "An empty input gives two empty lists, not an error"
    - "Your docstrings say why each function is O(n) or O(n log n)"
  challenge: "Generate 200,000 random records and time both functions with `time.perf_counter()`. Then write the naive nested version and time that on 5,000."
---

Four built-in containers cover most of what you'll write. The skill isn't knowing their methods. It's noticing what your program asks of the data: do you go through it in order, look things up by name, or ask "have I seen this before?"

## The four containers

| Container | Looks like | Keeps order | Duplicates | Use it when |
|---|---|---|---|---|
| List | `[3, 1, 3]` | Yes | Yes | Order matters, or you'll go through all of it |
| Tuple | `(12.9, 77.5)` | Yes | Yes | A small fixed group that belongs together |
| Dictionary | `{"asha": 31}` | Insertion order | Keys are unique | You look things up by a key |
| Set | `{3, 1}` | No | No | You ask "is it in there?" or need unique values |

```python run
cart = ["pen", "book", "pen"]
cart.append("bag")
print(cart[0], cart[-1], cart[1:3])

stock = {"pen": 40, "book": 3}
stock["bag"] = 7
print(stock["pen"], stock.get("lamp", 0))

print(sorted(set(cart)))

point = (12.97, 77.59)
lat, lon = point
print(lat)
```
```text
pen bag ['book', 'pen']
40 0
['bag', 'book', 'pen']
12.97
```

`stock["lamp"]` would raise `KeyError`. `stock.get("lamp", 0)` gives you a fallback. Use the first when a missing key means something is broken, and the second when missing is normal.

Tuples can't be changed after you make them. That sounds like a limit, and it's the point: an unchangeable value can be a dictionary key, and nobody can alter it behind your back.

## Why dictionaries and sets are fast

To find a value in a list, Python checks the items one by one. A dictionary works differently. It runs the key through a **hash function**, which turns it into a number, and that number says which slot to look in. One jump, however large the dictionary is.

```flow TB "Finding one value: a list walks, a dictionary jumps"
q[Where is 'meera'?] -> l[List|check each item]: up to n steps
q -> h*[hash('meera')]: 1 step
h -> s+[Go to that slot]
```

You can see the difference without a stopwatch by counting the steps:

```python run
def steps_in_list(items: list[int], wanted: int) -> int:
    for step, item in enumerate(items, start=1):
        if item == wanted:
            return step
    return len(items)


for size in (1_000, 1_000_000):
    print(f"{size:>9,} items: {steps_in_list(list(range(size)), size - 1):>9,} steps")
```
```text
    1,000 items:     1,000 steps
1,000,000 items: 1,000,000 steps
```

A set of either size needs about one.

## Big-O, in plain words

Big-O describes how the work **grows** when the input grows. It ignores exact times, because those depend on the machine.

| Notation | If the data is 10 times bigger | Typical example |
|---|---|---|
| O(1) | Same work | Dictionary lookup |
| O(log n) | A few more steps | Binary search in sorted data |
| O(n) | 10 times the work | One loop |
| O(n log n) | A bit more than 10 times | Sorting |
| O(n²) | 100 times the work | A loop inside a loop |

The practical version: one loop is fine. Two loops side by side are fine. A loop **inside** a loop over the same data is where you stop and think.

**Space complexity** asks the same question about memory. Often you trade one for the other, as the next example does.

## The pattern behind many interview problems

*Given a list of prices, find two that add up to a target.* The obvious way compares every pair, which is O(n²). The better way asks, for each price, "have I already seen the number I need?" That's a lookup, so use a dictionary.

```python title="two_sum.py" run
def two_sum(prices: list[int], target: int) -> tuple[int, int] | None:
    """Positions of two prices that add up to target. O(n) time, O(n) space."""
    seen: dict[int, int] = {}
    for i, price in enumerate(prices):
        need = target - price
        if need in seen:
            return seen[need], i
        seen[price] = i
    return None


print(two_sum([40, 15, 60, 25], 85))
print(two_sum([1, 2], 10))
```
```text
(2, 3)
None
```

The same idea finds duplicates, counts words, and groups anagrams. Counting is common enough to have its own tool:

```python run
from collections import Counter, defaultdict

print(Counter("mississippi").most_common(2))

groups: defaultdict[str, list[str]] = defaultdict(list)
for word in ["listen", "silent", "enlist", "google"]:
    groups["".join(sorted(word))].append(word)
print(list(groups.values()))
```
```text
[('i', 4), ('s', 4)]
[['listen', 'silent', 'enlist'], ['google']]
```

## Stacks and queues

A **stack** is last in, first out, like a pile of plates. Undo history and "are these brackets balanced?" are stack problems. A plain list does the job with `append` and `pop`.

A **queue** is first in, first out, like a line at a counter. Use `deque` for it. `list.pop(0)` works too, but it shifts every remaining item along, so it's O(n) each time.

```python title="brackets.py" run
from collections import deque


def balanced(text: str) -> bool:
    pairs = {")": "(", "]": "[", "}": "{"}
    stack: list[str] = []
    for char in text:
        if char in pairs.values():
            stack.append(char)
        elif char in pairs and (not stack or stack.pop() != pairs[char]):
            return False
    return not stack


print(balanced("f(a[1])"), balanced("f(a[1)]"), balanced("(("))

jobs = deque(["email", "report"])
jobs.append("backup")
print(jobs.popleft(), list(jobs))
```
```text
True False False
email ['report', 'backup']
```

The last check, `return not stack`, catches brackets that were opened and never closed. Leaving it out is the usual mistake.

## Sorting and searching

`sorted()` returns a new list. `list.sort()` changes the list and returns `None`, so `x = x.sort()` loses your data.

```python run
from bisect import bisect_left

people = [("Asha", 31), ("Ravi", 25), ("Meera", 31)]
print(sorted(people, key=lambda p: (-p[1], p[0])))

scores = [35, 48, 52, 67, 90]          # already sorted
i = bisect_left(scores, 52)
print(i, scores[i] == 52)
```
```text
[('Asha', 31), ('Meera', 31), ('Ravi', 25)]
2 True
```

The `key` says what to sort by: oldest first, then by name. `bisect` does a **binary search**. It looks at the middle item, throws away the half that can't contain the answer, and repeats. A million sorted items take about 20 steps.

## Recursion

A recursive function calls itself on a smaller piece of the problem. It suits data that contains itself: folders inside folders, comments with replies.

```python run
def total_size(folder: dict) -> int:
    """Files are numbers, folders are dictionaries."""
    total = 0
    for item in folder.values():
        total += total_size(item) if isinstance(item, dict) else item
    return total


print(total_size({"a.txt": 10, "photos": {"1.jpg": 200, "old": {"2.jpg": 50}}}))
```
```text
260
```

Every recursive function needs a case that doesn't recurse. Here, it's a file. Python also stops at about 1,000 nested calls by default, so for very deep data use a loop with your own stack.

## Common mistakes

- **`if x in big_list` inside a loop.** It reads like one step and costs n. Turn the list into a set once, before the loop.
- **Two names for one list.** After `b = a`, both names point at the same list. Use `b = a.copy()` when you want a separate one.
- **`{}` for an empty set.** That's an empty dictionary. Write `set()`.
- **Trying to use a list as a dictionary key.** You get `TypeError: unhashable type`. Use a tuple.

## Trade-offs

A dictionary uses noticeably more memory than a list of the same values. For a few thousand items it doesn't matter, and for tens of millions it does. Sorting first and then using binary search is slower per lookup than a set, but it needs no extra structure and can also answer "what's the next value above 50?"

And don't optimise on reflex. If a list never holds more than 20 items, a loop inside a loop is fine, and the simpler code wins.

## Summary

- Looking something up by name or asking "seen it?" means a dictionary or a set.
- One loop scales. A loop inside a loop over the same data usually doesn't.
- Many interview problems become easy once you ask what you wish you had already stored.

## References

- [Data structures, in the Python tutorial](https://docs.python.org/3/tutorial/datastructures.html)
- [`collections`: container datatypes](https://docs.python.org/3/library/collections.html)
- [Sorting techniques](https://docs.python.org/3/howto/sorting.html)
- [Time complexity of built-in operations](https://wiki.python.org/moin/TimeComplexity)
