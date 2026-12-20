---
title: Algorithms and problem-solving patterns
article: Eight patterns that solve most interview problems
description: Two pointers, sliding windows, prefix sums, heaps, stacks, intervals, binary search and backtracking, with a method for problems you've never seen.
phase: 2
level: intermediate
minutes: 900
requires: [data-structures, functions-modules-oop, advanced-python]
why: You know the containers. Now you learn to recognise which problem calls for which one. It's the part of technical interviews that practice improves the most, and it makes everyday code faster too.
objectives:
  - "Follow a fixed method from problem text to tested solution"
  - "Recognise eight common patterns from clues in the question"
  - "State the time and memory cost of your solution, and defend it"
  - "Solve a typical medium problem in about 30 minutes"
outcome: A new problem looks like a variation of something you've done before, and you know where to start.
topics: [Two pointers, Sliding window, Prefix sums, Hash maps, Monotonic stack, Heaps, Intervals, Binary search, Linked lists, Backtracking, Complexity]
related:
  - { to: "chapter:data-structures", why: "Big-O and the basic containers, if you need them again." }
  - { to: "chapter:career", why: "How to talk while you solve a problem in an interview." }
versions: Python 3.15, standard library only
checked: 2026-12-20
exercise:
  title: Thirty problems in three weeks
  goal: "Solve 30 problems, grouped by pattern, and keep notes that you'll read again before an interview."
  steps:
    - "Create a repository called `algorithms` with one file per problem. Each file has the function, its complexity in the docstring, and at least three tests."
    - "Solve three or four easy or medium problems for each pattern. Use a free list such as NeetCode 150 or the LeetCode study plans."
    - "Work for at most 35 minutes on each. Then read a solution, close it, and write your own from memory."
    - "After each problem, write one line: which clue in the text pointed to the pattern?"
    - "Solve the ones you failed again, after three days and after ten."
  expected: "30 files, all tests pass, and a `PATTERNS.md` in your own words that fits on one page."
  hints:
    - "Say your idea out loud before you type. If you can't explain it, you don't have it yet."
    - "Write the slow version first when you're stuck. It's a correct answer to compare against."
  checklist:
    - "Every file states time and memory cost"
    - "Each problem has a test for empty input and one for a single element"
    - "You solved at least ten of them twice"
  challenge: "Use `hypothesis` to compare your fast solution with the slow one on hundreds of random inputs."
---

Nobody invents an algorithm from nothing in 40 minutes. People who do well in interviews have seen the pattern before and recognise it. There are fewer patterns than you'd think.

## A method for any problem

1. **Repeat the problem** in your own words, with one example worked out by hand.
2. **Ask about the limits.** How big is the input? Can it be empty? Negative numbers? Duplicates?
3. **Say the obvious solution** and its cost, even if it's slow.
4. **Find the waste.** What does the slow version work out again and again? The pattern usually removes exactly that.
5. **Write it**, then walk through your example line by line.
6. **Test the edges:** nothing, one item, all the same, already sorted.

The size of the input tells you what you can afford. As a rough guide for about a second of work:

| Input size | Affordable | Typical approach |
|---|---|---|
| up to 20 | O(2ⁿ) | Try every combination |
| up to 5,000 | O(n²) | Two nested loops |
| up to a million | O(n log n) | Sorting, heaps, binary search |
| larger | O(n) or O(log n) | One pass, hash map, two pointers |

## 1. Two pointers

**Clue:** sorted data, pairs, or comparing the two ends.

```python title="two_pointers.py" run
def pair_with_sum(numbers: list[int], target: int) -> tuple[int, int] | None:
    left, right = 0, len(numbers) - 1
    while left < right:
        total = numbers[left] + numbers[right]
        if total == target:
            return numbers[left], numbers[right]
        if total < target:
            left += 1             # need more, and only the left side can give more
        else:
            right -= 1
    return None


def is_palindrome(text: str) -> bool:
    letters = [c.lower() for c in text if c.isalnum()]
    return all(letters[i] == letters[-1 - i] for i in range(len(letters) // 2))


print(pair_with_sum([1, 3, 4, 6, 8, 11], 10))
print(is_palindrome("Never odd or even"))
```
```text
(4, 6)
True
```

Each step rules out one number for good, so a search over all pairs shrinks from O(n²) to O(n).

## 2. Sliding window

**Clue:** the longest, shortest or best **run of neighbours** that meets a condition.

```python title="window.py" run
def longest_unique(text: str) -> str:
    last_seen: dict[str, int] = {}
    start = best_start = best_length = 0
    for end, char in enumerate(text):
        if last_seen.get(char, -1) >= start:
            start = last_seen[char] + 1      # jump past the earlier copy
        last_seen[char] = end
        if end - start + 1 > best_length:
            best_start, best_length = start, end - start + 1
    return text[best_start:best_start + best_length]


print(longest_unique("abcabcbb"), longest_unique("pwwkew"), repr(longest_unique("")))
```
```text
abc wke ''
```

The window grows on the right and shrinks on the left. Both edges only move forward, so the total work is O(n), even when there's a loop inside the loop.

## 3. Prefix sums

**Clue:** many questions about the total of a range.

```python title="prefix.py" run
from itertools import accumulate

sales = [5, 2, 7, 1, 9, 4]
running = [0, *accumulate(sales)]


def total(first: int, last: int) -> int:
    """Sum of sales[first..last], both included."""
    return running[last + 1] - running[first]


def count_ranges_with_sum(numbers: list[int], target: int) -> int:
    seen, current, found = {0: 1}, 0, 0
    for n in numbers:
        current += n
        found += seen.get(current - target, 0)
        seen[current] = seen.get(current, 0) + 1
    return found


print(running, total(1, 3), count_ranges_with_sum([1, 2, 3, -3, 3], 3))
```
```text
[0, 5, 7, 14, 15, 24, 28] 10 5
```

Prepare once, then answer each question in O(1). The second function combines the idea with a hash map, which is one of the most common medium problems.

## 4. A stack that stays sorted

**Clue:** "the next greater", "how long until", or matching brackets.

```python title="stacks.py" run
def days_until_warmer(temperatures: list[int]) -> list[int]:
    answer = [0] * len(temperatures)
    waiting: list[int] = []                  # days that haven't found a warmer one
    for day, degrees in enumerate(temperatures):
        while waiting and temperatures[waiting[-1]] < degrees:
            earlier = waiting.pop()
            answer[earlier] = day - earlier
        waiting.append(day)
    return answer


def balanced(text: str) -> bool:
    pairs, stack = {")": "(", "]": "[", "}": "{"}, []
    for char in text:
        if char in pairs.values():
            stack.append(char)
        elif char in pairs and (not stack or stack.pop() != pairs[char]):
            return False
    return not stack


print(days_until_warmer([22, 21, 19, 23, 25, 20]))
print(balanced("{[()]}"), balanced("(]"), balanced("(("))
```
```text
[3, 2, 1, 1, 0, 0]
True False False
```

## 5. Heaps: the best few

**Clue:** "top k", "k closest", "merge sorted lists", or always needing the smallest item next.

```python title="heaps.py" run
import heapq
from collections import Counter

words = "to be or not to be that is the question to ask".split()
counts = Counter(words)
print(heapq.nlargest(2, counts.items(), key=lambda item: (item[1], item[0])))

tasks = [(3, "write report"), (1, "fix outage"), (2, "answer mail")]
heapq.heapify(tasks)
heapq.heappush(tasks, (1, "call customer"))
print([heapq.heappop(tasks)[1] for _ in range(3)])

print(list(heapq.merge([1, 4, 9], [2, 3, 10])))
```
```text
[('to', 3), ('be', 2)]
['call customer', 'fix outage', 'answer mail']
[1, 2, 3, 4, 9, 10]
```

A heap always gives you the smallest item, and adding or removing costs O(log n). Keeping the best 10 of a million needs a heap of 10, not a sort of a million.

## 6. Intervals

**Clue:** meetings, bookings, ranges that overlap. Sort by the start, and then one pass is enough.

```python title="intervals.py" run
def merge(intervals: list[tuple[int, int]]) -> list[tuple[int, int]]:
    merged: list[tuple[int, int]] = []
    for start, end in sorted(intervals):
        if merged and start <= merged[-1][1]:
            merged[-1] = (merged[-1][0], max(merged[-1][1], end))
        else:
            merged.append((start, end))
    return merged


print(merge([(9, 11), (14, 16), (10, 12), (15, 15)]))
```
```text
[(9, 12), (14, 16)]
```

## 7. Binary search, also on the answer

**Clue:** sorted data, or "the smallest value for which this works".

```python title="binary.py" run
import math
from bisect import bisect_left


def slowest_speed(piles: list[int], hours: int) -> int:
    """Fewest items per hour that still finishes every pile in time."""
    low, high = 1, max(piles)
    while low < high:
        speed = (low + high) // 2
        if sum(math.ceil(p / speed) for p in piles) <= hours:
            high = speed              # works, so try slower
        else:
            low = speed + 1
    return low


print(bisect_left([10, 20, 20, 30], 20), slowest_speed([3, 6, 7, 11], 8))
```
```text
1 4
```

The second function doesn't search a list at all. It searches the possible **answers**. If a speed works, every higher one does too, so half of the range can be thrown away each time. For a plain sorted list, use `bisect` from the standard library and don't write your own.

## 8. Backtracking

**Clue:** "all combinations", "all arrangements", puzzles. Choose, explore, undo.

```python title="backtrack.py" run
def combinations_to(target: int, coins: list[int]) -> list[list[int]]:
    found: list[list[int]] = []

    def explore(start: int, left: int, chosen: list[int]) -> None:
        if left == 0:
            found.append(chosen.copy())
            return
        for i in range(start, len(coins)):
            if coins[i] <= left:
                chosen.append(coins[i])              # choose
                explore(i, left - coins[i], chosen)  # explore
                chosen.pop()                         # undo

    explore(0, target, [])
    return found


print(combinations_to(7, [2, 3, 7]))
```
```text
[[2, 2, 3], [7]]
```

The `.copy()` matters. Without it, every entry in `found` is the same list, and it ends up empty. If you only need the plain combinations, `itertools` has `combinations`, `permutations` and `product`.

## Linked lists, briefly

Python programmers rarely write one, but interviewers ask. Three ideas cover almost everything: keep a **dummy** node in front so that the first one isn't special, use a **slow and a fast** pointer to find the middle or a loop, and reverse by walking along and turning each pointer round.

```python title="linked.py" run
from dataclasses import dataclass


@dataclass
class Node:
    value: int
    next: "Node | None" = None


def reverse(head: Node | None) -> Node | None:
    previous = None
    while head:
        head.next, previous, head = previous, head, head.next
    return previous


node = reverse(Node(1, Node(2, Node(3))))
while node:
    print(node.value, end=" ")
    node = node.next
```
```text
3 2 1
```

## Checking yourself with random tests

A slow, obviously correct version is the best test for a fast one:

```python title="test_pairs.py" test
from hypothesis import given
from hypothesis import strategies as st

from two_pointers import pair_with_sum


@given(st.lists(st.integers(-50, 50), max_size=12), st.integers(-100, 100))
def test_agrees_with_the_slow_version(numbers, target):
    numbers.sort()
    exists = any(a + b == target for i, a in enumerate(numbers) for b in numbers[i + 1:])
    assert (pair_with_sum(numbers, target) is not None) == exists
```

## Common mistakes

- **Starting to type at once.** Five minutes of thinking save twenty of deleting.
- **Reading the solution after ten minutes.** The struggle is the part that teaches you. Equally, don't sit there for three hours.
- **Hundreds of easy problems.** After a few per pattern you stop learning. Move on to medium.
- **Never coming back.** Solving the same problem again after ten days teaches more than a new one.

## Does this matter outside interviews?

You won't reverse a linked list at work. You will avoid a nested loop over 100,000 orders, merge overlapping bookings, and keep a top-ten list. The larger benefit is the habit: state the limits, start simple, find the repeated work.

## Summary

- Use the same six steps each time, starting with an example by hand.
- The input size tells you which complexity you need.
- Match the clue to the pattern, then adapt it.
- Practise by pattern, and repeat the ones you failed.

## References

- [`heapq`](https://docs.python.org/3/library/heapq.html), [`bisect`](https://docs.python.org/3/library/bisect.html) and [`itertools`](https://docs.python.org/3/library/itertools.html)
- [NeetCode roadmap](https://neetcode.io/roadmap): free problems, grouped by pattern
- [VisuAlgo](https://visualgo.net/en): animations of the classic algorithms
