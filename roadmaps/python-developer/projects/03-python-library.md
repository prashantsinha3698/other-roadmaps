---
title: A library on PyPI
description: A small, typed and well-tested Python package with documentation, published from GitHub without a stored password.
problem: "Code that only its author uses can get away with a lot. A library has to have a clear interface, explain itself, and keep its promises between versions."
usecase: "A rate limiter, a retry decorator, a parser for a file format, or a piece that you've now written in three projects."
level: intermediate
hours: 15 to 20 hours
requires: [testing-quality, advanced-python, concurrency-performance, software-design]
stack: [Python 3.13 to 3.15, uv, pytest, Hypothesis, Ruff, mypy, GitHub Actions, PyPI]
requirements:
  - "It solves one problem, and its README shows the solution in the first ten lines"
  - "It has no dependencies, or a good reason for each one"
  - "Complete type hints, checked with mypy in strict mode, and a `py.typed` file"
  - "It works with normal and with async functions"
  - "Tests run on three Python versions"
  - "A release from a Git tag, with trusted publishing and a changelog"
steps:
  - { title: Choose something small, text: "Good: “limits calls to 10 a second”. Too large: “a web framework”. Look on PyPI for what exists, and write down how yours is different. Learning is a good enough reason." }
  - { title: Write the README first, text: "Show how it should feel to use it, before any code exists. Change it until it reads well. That's your interface." }
  - { title: Build the core, text: "Pass the clock and the sleep function in, so that tests take milliseconds. Start with the normal version, then add the async one." }
  - { title: Test properties, text: "With [Hypothesis](chapter:algorithm-patterns), describe what's always true, for example “never more than N calls in any window”, and let it search for a counter-example." }
  - { title: Decide about threads, text: "Either make it safe with a lock and test that, or write in the documentation that it isn't." }
  - { title: Document it, text: "A docstring with an example for each public function. Run the examples as tests with `--doctest-modules`." }
  - { title: Publish it, text: "First to TestPyPI. Install it in an empty folder and follow your own README. Then to PyPI, from a GitHub release." }
result: "`uv add your-package` works on any computer, and the example from your README runs unchanged."
tests:
  - "The limit holds when 50 threads call at the same time"
  - "The decorator keeps the name, docstring and types of the function"
  - "No test really sleeps. The whole suite takes under two seconds"
  - "The built package contains `py.typed`, and no test files"
challenges:
  - ["Types for a decorator", "Use `ParamSpec` and a type variable, as in [the advanced Python chapter](chapter:advanced-python). Check the result with `reveal_type`."]
  - ["A name that's taken", "Search on PyPI before you get attached to it. Don't choose one that differs from a well-known package by only one letter."]
  - ["Breaking something for others", "Mark the old way with `warnings.deprecated` for one version, and remove it in the next major one."]
extensions:
  - "A version that keeps its state in Redis, so that several servers share a limit"
  - "Documentation as a website, with MkDocs or Sphinx"
  - "Measurements of how much time your wrapper adds to a call"
run: ["uv run pytest", "uv build && uv publish --index testpypi"]
---

## How it fits together

```flow LR "A small outside, a tested inside"
user[Someone's code] -> pub*[Public interface|a decorator and two classes]
pub -> sync[Normal version]
pub -> asy[Async version]
sync -> core+[Core|only arithmetic and a clock]
asy -> core
```

Everything that isn't in `__init__.py` is internal, and you can change it whenever you like. So export little. Adding something later is easy, and taking it away isn't.

## Folder structure

```text
your-package/
├── pyproject.toml
├── README.md
├── CHANGELOG.md
├── LICENSE
├── src/your_package/
│   ├── __init__.py       # the public names, and __all__
│   ├── _core.py
│   ├── _sync.py
│   ├── _async.py
│   └── py.typed
├── tests/
└── .github/workflows/    # ci.yml and publish.yml
```
