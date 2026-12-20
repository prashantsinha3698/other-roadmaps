---
title: Trees, graphs and dynamic programming
article: The three topics that look hardest, taken one step at a time
description: Tree traversal, tries, breadth-first and depth-first search, topological order, Dijkstra's algorithm and dynamic programming with real uses.
phase: 2
level: advanced
minutes: 900
requires: [algorithm-patterns]
why: Folders, menus, dependencies, road maps and recommendations are all trees or graphs. Dynamic programming is the idea of a cache, applied to a calculation. Both come up in harder interviews and in real systems.
objectives:
  - "Walk through a tree in depth and in breadth"
  - "Turn a real problem into a graph, and choose the right search"
  - "Order tasks by their dependencies, and detect a cycle"
  - "Develop a dynamic-programming solution from plain recursion"
outcome: You can recognise a graph behind an ordinary-looking problem, and solve it with a search you wrote yourself.
topics: [Binary trees, Binary search trees, Tries, Graphs, BFS, DFS, Topological sort, Dijkstra, Union-find, Memoisation, Dynamic programming]
related:
  - { to: "chapter:algorithm-patterns", why: "Heaps and backtracking, which both come back here." }
  - { to: "chapter:data-engineering", why: "A data pipeline is a graph of tasks in topological order." }
versions: Python 3.15, standard library only
checked: 2026-12-20
exercise:
  title: A build tool in 80 lines
  goal: "Write a small program that runs tasks in the right order, and tells the user clearly when that's impossible."
  steps:
    - "Read a TOML file in which each task has a command and a list of tasks it depends on."
    - "Work out the order. If there's a cycle, print the tasks that form it, such as `a -> b -> a`."
    - "Run the tasks. If one fails, skip everything that depends on it and continue with the rest."
    - "Add `--dry-run`, which only prints the order."
    - "Then solve ten tree and graph problems and eight dynamic-programming problems from your practice list."
  expected: "A file with ten tasks runs in a valid order. A cycle gives a readable message and no traceback."
  hints:
    - "`tomllib` reads TOML. `graphlib.TopologicalSorter` solves the ordering, so write yours first and compare."
    - "For dynamic programming, always write the recursive version first, then add `@cache`."
  checklist:
    - "A task that depends on an unknown one gives a clear error"
    - "A failed task never leads to its dependants being run"
    - "You can say what one entry in each of your tables means"
  challenge: "Run tasks at the same time when they don't depend on each other."
---

## Trees

A tree is made of nodes with children, and there are no loops. A folder structure is one, and so are an HTML page, a JSON document and a company's reporting lines.

There are two ways to walk through it. **Depth first** goes down one branch to the end and then returns. Recursion fits it perfectly. **Breadth first** visits level by level, and uses a queue.

```python title="trees.py" run
from collections import deque
from dataclasses import dataclass


@dataclass
class Node:
    value: int
    left: "Node | None" = None
    right: "Node | None" = None


root = Node(8, Node(3, Node(1), Node(6)), Node(10, None, Node(14)))


def in_order(node: Node | None) -> list[int]:
    return [] if node is None else [*in_order(node.left), node.value, *in_order(node.right)]


def depth(node: Node | None) -> int:
    return 0 if node is None else 1 + max(depth(node.left), depth(node.right))


def levels(node: Node) -> list[list[int]]:
    result, queue = [], deque([node])
    while queue:
        result.append([n.value for n in queue])
        queue = deque(child for n in queue for child in (n.left, n.right) if child)
    return result


def is_search_tree(node: Node | None, low: float = float("-inf"), high: float = float("inf")) -> bool:
    if node is None:
        return True
    return low < node.value < high and is_search_tree(node.left, low, node.value) and is_search_tree(node.right, node.value, high)


print(in_order(root), depth(root), levels(root), is_search_tree(root))
```
```text
[1, 3, 6, 8, 10, 14] 3 [[8], [3, 10], [1, 6, 14]] True
```

Most recursive tree functions have the shape of `depth`: what's the answer for nothing, and how do I combine the answers of the two sides?

This one is a **binary search tree**: everything on the left is smaller, everything on the right larger. Looking up a value takes O(log n) as long as the tree is balanced, and walking it in order gives sorted output. Database indexes use a wider relative, the **B-tree**. That's why an index makes both "equals" and "between" fast.

The usual mistake in `is_search_tree` is to compare a node only with its direct children. A value deep down has to respect every ancestor, which is what `low` and `high` carry along.

### Tries: trees of letters

```python title="trie.py" run
class Trie:
    def __init__(self) -> None:
        self.children: dict[str, Trie] = {}
        self.is_word = False

    def add(self, word: str) -> None:
        node = self
        for char in word:
            node = node.children.setdefault(char, Trie())
        node.is_word = True

    def starting_with(self, prefix: str) -> list[str]:
        node = self
        for char in prefix:
            if char not in node.children:
                return []
            node = node.children[char]
        return sorted(node._words(prefix))

    def _words(self, so_far: str) -> list[str]:
        own = [so_far] if self.is_word else []
        return own + [w for c, child in self.children.items() for w in child._words(so_far + c)]


trie = Trie()
for word in ("django", "docker", "docs", "do", "pandas"):
    trie.add(word)
print(trie.starting_with("do"), trie.starting_with("x"))
```
```text
['do', 'docker', 'docs'] []
```

That's autocomplete. The cost depends on the length of the prefix, and not on how many words there are.

## Graphs

A graph has nodes and connections, and loops are allowed. In Python, a dictionary of neighbours is usually all you need: `{"Pune": ["Mumbai", "Nashik"], ...}`.

The important step is **seeing** the graph. Airports and flights are obvious. Less obvious: cells in a grid, where neighbours touch; words that differ by one letter; courses and what they require; accounts that share a phone number.

### Breadth first finds the shortest way

When every step costs the same, the first time BFS reaches a node is by a shortest path.

```python title="bfs.py" run
from collections import deque


def fewest_steps(maze: list[str]) -> int | None:
    rows, cols = len(maze), len(maze[0])
    queue = deque([(0, 0, 0)])
    seen = {(0, 0)}
    while queue:
        row, col, steps = queue.popleft()
        if (row, col) == (rows - 1, cols - 1):
            return steps
        for r, c in ((row + 1, col), (row - 1, col), (row, col + 1), (row, col - 1)):
            if 0 <= r < rows and 0 <= c < cols and maze[r][c] != "#" and (r, c) not in seen:
                seen.add((r, c))
                queue.append((r, c, steps + 1))
    return None


print(fewest_steps(["..#.", ".#..", "....", "#.#."]), fewest_steps([".#", "#."]))
```
```text
6 None
```

> [!WARNING]
> Mark a node as seen when you **add** it to the queue, not when you take it out. Otherwise the same node is added many times, and a large graph takes for ever. Without `seen` at all, any loop runs endlessly.

### Depth first finds order

You can't install a package before the ones it depends on. An order that respects all such arrows is a **topological order**, and it exists only if there's no cycle.

```python title="order.py" run
def build_order(needs: dict[str, list[str]]) -> list[str]:
    order: list[str] = []
    state: dict[str, str] = {}

    def visit(task: str, path: list[str]) -> None:
        if state.get(task) == "done":
            return
        if state.get(task) == "visiting":
            raise ValueError("cycle: " + " -> ".join([*path[path.index(task):], task]))
        state[task] = "visiting"
        for other in needs.get(task, []):
            visit(other, [*path, task])
        state[task] = "done"
        order.append(task)

    for task in needs:
        visit(task, [])
    return order


print(build_order({"deploy": ["test", "build"], "test": ["build"], "build": ["install"], "install": []}))
try:
    build_order({"a": ["b"], "b": ["c"], "c": ["a"]})
except ValueError as error:
    print(error)
```
```text
['install', 'build', 'test', 'deploy']
cycle: a -> b -> c -> a
```

The three states are the trick: not visited, on the current path, finished. Meeting a node that's on the current path means that you've gone round in a circle. In real code, use `graphlib.TopologicalSorter` from the standard library.

### Dijkstra: when steps cost different amounts

Take BFS, and replace the queue with a heap, so that the cheapest place comes out first.

```python title="dijkstra.py" run
import heapq


def cheapest(graph: dict[str, dict[str, int]], start: str, goal: str) -> tuple[int, list[str]] | None:
    heap = [(0, start, [start])]
    done: set[str] = set()
    while heap:
        cost, place, path = heapq.heappop(heap)
        if place == goal:
            return cost, path
        if place in done:
            continue
        done.add(place)
        for neighbour, price in graph.get(place, {}).items():
            if neighbour not in done:
                heapq.heappush(heap, (cost + price, neighbour, [*path, neighbour]))
    return None


roads = {"Pune": {"Mumbai": 150, "Nashik": 210}, "Mumbai": {"Surat": 280, "Nashik": 170}, "Nashik": {"Surat": 230}}
print(cheapest(roads, "Pune", "Surat"), cheapest(roads, "Surat", "Pune"))
```
```text
(430, ['Pune', 'Mumbai', 'Surat']) None
```

It works only if no cost is negative.

| You need | Use |
|---|---|
| The fewest steps | BFS |
| The cheapest route with different costs | Dijkstra |
| Whether something is connected, or which groups exist | DFS, or union-find |
| An order that respects dependencies | Topological sort |

**Union-find** deserves a name-check. It answers "are these two in the same group?" while connections keep arriving, in close to constant time. Look it up when a problem merges groups step by step.

## Dynamic programming

The name is intimidating. The idea isn't: **if the same smaller question keeps coming up, write the answer down.**

Take the classic: the fewest coins that make an amount. Always start with plain recursion, and ask what the last step could have been.

```python title="coins.py" run
from functools import cache


def fewest_coins(amount: int, coins: tuple[int, ...]) -> int | None:
    @cache
    def best(left: int) -> float:
        if left == 0:
            return 0
        return min((1 + best(left - c) for c in coins if c <= left), default=float("inf"))

    answer = best(amount)
    return None if answer == float("inf") else int(answer)


def fewest_coins_table(amount: int, coins: tuple[int, ...]) -> int | None:
    table = [0] + [float("inf")] * amount        # table[n] = fewest coins that make n
    for n in range(1, amount + 1):
        table[n] = min((1 + table[n - c] for c in coins if c <= n), default=float("inf"))
    return None if table[amount] == float("inf") else int(table[amount])


print(fewest_coins(11, (1, 5, 6, 9)), fewest_coins_table(11, (1, 5, 6, 9)), fewest_coins(3, (2,)))
```
```text
2 2 None
```

Without `@cache`, the first version takes exponential time. With it, each amount is worked out once. The second version fills a table from small to large, which avoids Python's recursion limit. Both use the same formula.

Note that taking the largest coin first, a **greedy** approach, gives 9 + 1 + 1 here: three coins. The right answer is two. Greedy solutions need a proof. Dynamic programming just tries everything without repeating work.

The four questions, every time:

1. **State.** What do I need to know to answer the smaller question? Here, the amount that's left.
2. **Choice.** What could the last step have been?
3. **Base case.** Which answers are obvious?
4. **Order.** In which order can I fill the table?

With two inputs, the state has two parts. This one measures how different two texts are, and it's behind spell checkers and `git diff`:

```python title="edits.py" run
from functools import cache


def edits(a: str, b: str) -> int:
    @cache
    def cost(i: int, j: int) -> int:
        """Fewest edits to turn a[i:] into b[j:]."""
        if i == len(a) or j == len(b):
            return len(a) - i + len(b) - j
        if a[i] == b[j]:
            return cost(i + 1, j + 1)
        return 1 + min(cost(i + 1, j), cost(i, j + 1), cost(i + 1, j + 1))

    return cost(0, 0)


print(edits("kitten", "sitting"), min(["status", "stash", "switch"], key=lambda c: edits("stauts", c)))
```
```text
3 status
```

Writing the meaning of the state as a sentence, as in that docstring, fixes most dynamic-programming bugs before they happen.

## Common mistakes

- **Looking for the formula first.** Write the recursion. The formula is already in it.
- **Recursion that's too deep.** Python stops at about 1,000 levels. Use a stack, a queue or a table for large inputs.
- **Copying the whole path at each step.** Fine for small graphs, as above. For large ones, store where you came from and rebuild the path at the end.
- **Using BFS when the steps have different costs.** It finds the fewest steps, not the cheapest route.

## Summary

- Trees: answer for nothing, then combine both sides.
- Graphs: see the nodes and connections first, then pick BFS, DFS or Dijkstra.
- Keep a set of what you've seen, and add to it early.
- Dynamic programming is recursion plus memory. Say in words what one entry means.

## References

- [`graphlib`](https://docs.python.org/3/library/graphlib.html) and [`functools.cache`](https://docs.python.org/3/library/functools.html#functools.cache)
- [MIT 6.006: Introduction to Algorithms](https://ocw.mit.edu/courses/6-006-introduction-to-algorithms-spring-2020/), a free university course
- [NetworkX](https://networkx.org/), the graph library to use at work
