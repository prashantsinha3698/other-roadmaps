---
title: Getting started with Python
article: Setting up a proper Python development environment
description: Install Python, run your first program, and set up a project with uv so its dependencies never clash with anything else on your machine.
phase: 1
level: beginner
minutes: 120
why: Most early frustration with Python is not about the language. It's about which Python is running and where a package went. Sorting that out first saves hours later.
objectives:
  - "Say which Python is running, and why that matters"
  - "Create a project with its own virtual environment using `uv`"
  - "Add, pin and remove a dependency"
  - "Run and debug a program from VS Code"
outcome: You have a project folder that anyone else can clone and run with one command.
topics: [What Python is, Use cases, Installing Python, Versions, VS Code, Terminal, Virtual environments, pip, uv, Project structure, Dependencies, Debugging basics]
related:
  - { to: "chapter:packaging-deployment", why: "The same project file, taken all the way to production." }
  - { to: "chapter:claude-developer/first-api-call", why: "Already comfortable with Python? This uses the same setup to call an LLM." }
versions: Python 3.15 and uv 0.13
checked: 2026-12-15
exercise:
  title: A project someone else can run
  goal: "Create a small project, give it one dependency, then prove it works from a clean copy."
  steps:
    - "Run `uv init weather-note` and open the folder in VS Code."
    - "Add the `rich` package with `uv add rich`."
    - "In `main.py`, print a two-column table (day, temperature) with `rich.table.Table`. Make up the numbers."
    - "Copy the folder somewhere else **without** the `.venv` folder, then run `uv run main.py` in the copy."
  expected: "The copy creates its own `.venv`, installs the same version of `rich`, and prints the same table."
  hints:
    - "`Table()` has `add_column(name)` and `add_row(...)`. Print it with `rich.print(table)`."
    - "If the copy can't find `rich`, check that you copied `pyproject.toml` and `uv.lock`."
  checklist:
    - "`pyproject.toml` lists `rich` as a dependency"
    - "`uv.lock` exists, and you know why it should be committed"
    - "`.venv` is in `.gitignore`"
    - "The copy runs without you installing anything by hand"
  challenge: "Run the project on an older version with `uv run --python 3.13 main.py`. Then set `requires-python` so that 3.11 is refused."
---

Python is a general-purpose language. People use it for web backends, scripts that tidy up files, data work, testing, and nearly all current AI tooling. It reads close to plain English, and it runs without a compile step that you have to manage yourself.

You write a text file ending in `.py`, and a program called the **interpreter** runs it. That sounds simple, and it is, until your machine has three interpreters and a package you installed is "not found". This chapter is mostly about never having that problem.

## Which Python is running?

Open a terminal and ask:

```bash
python3 --version
which python3        # on Windows: where python
```

The second command matters more than the first. A Mac may have one Python from Apple's developer tools and another from Homebrew. A Linux machine needs its system Python for its own software. If you install packages into those, you can break things that aren't yours.

So the rule for the rest of this roadmap: **leave the system Python alone, and give every project its own environment.**

On versions: Python gets a new minor release each October, and each is supported for five years. At the time of writing Python 3.15 is current, and 3.12 to 3.14 are all still supported. For a new project, use the latest version unless a library you need hasn't caught up.

## What a virtual environment is

A virtual environment is a folder with its own Python and its own installed packages. Nothing more mysterious than that. Project A can use version 1 of a library while project B uses version 2, because each looks in its own folder.

```flow TB "Each project looks in its own .venv, so versions can't clash"
py~[Python 3.15|installed once] -> a[Project A|.venv]
py -> b[Project B|.venv]
a -> a1*[httpx 0.28]
b -> b1+[httpx 0.29]
```

Python can do this without extra tools, and you'll meet this form in many tutorials:

```bash
python3 -m venv .venv
source .venv/bin/activate      # Windows: .venv\Scripts\activate
python -m pip install httpx
```

"Activating" only changes your terminal so that `python` means the one in `.venv`. Close the terminal and it's gone, which is why people come back the next day to `ModuleNotFoundError`.

## Use uv for the whole job

[uv](https://docs.astral.sh/uv/) is one tool that installs Python versions, creates environments and manages packages. It isn't part of Python itself, but it has become a common choice because it replaces several separate tools. This roadmap uses it throughout.

```bash
# macOS and Linux
curl -LsSf https://astral.sh/uv/install.sh | sh

# Windows (PowerShell)
powershell -ExecutionPolicy ByPass -c "irm https://astral.sh/uv/install.ps1 | iex"
```

Those lines download a script and run it. It's reasonable to open the URL and read the script first, or to install uv with Homebrew or winget instead.

Now create a project:

```bash
uv init hello-python
cd hello-python
uv run main.py
```

```text
Using CPython 3.15.3
Creating virtual environment at: .venv
Hello from hello-python!
```

You didn't install Python, create an environment or activate anything. `uv run` did all three because it noticed they were missing.

Here's what it made:

| File | What it's for | Commit it? |
|---|---|---|
| `main.py` | Your code | Yes |
| `pyproject.toml` | The project's name, Python version and dependencies | Yes |
| `uv.lock` | The exact version of every package, including indirect ones | Yes |
| `.python-version` | The Python version this project uses | Yes |
| `.venv/` | The environment. It can always be rebuilt | No |

## Adding a dependency

```bash
uv add httpx
```

This does two things. It installs the package into `.venv`, and it writes the requirement into `pyproject.toml`:

```toml title="pyproject.toml"
[project]
name = "hello-python"
version = "0.1.0"
requires-python = ">=3.15"
dependencies = [
    "httpx>=0.29.0",
]
```

`>=0.29.0` says what you can live with. `uv.lock` records what you actually got, down to the exact version. That's how a colleague ends up with the same packages as you six months later. To undo it, run `uv remove httpx`.

> [!TIP]
> Never edit files inside `.venv`. If an environment gets into a strange state, delete the folder and run `uv sync`. Everything needed to rebuild it is in the two files you committed.

## Write something and run it

Replace `main.py` with this:

```python title="main.py" run
import sys


def greet(name: str) -> str:
    return f"Hello, {name}. This is Python {sys.version_info.major}."


if __name__ == "__main__":
    print(greet("Asha"))
```
```text
Hello, Asha. This is Python 3.
```

The last two lines look odd at first. `__name__` is `"__main__"` only when you run this file directly. If another file imports it to reuse `greet`, the `print` doesn't fire. Almost every script you read will end this way.

## Set up VS Code

Install the official **Python** extension from Microsoft. Then open the command palette, choose **Python: Select Interpreter**, and pick the one inside `.venv`. If the editor underlines an import that runs fine in the terminal, this setting is nearly always the reason: the editor and the terminal are looking at two different Pythons.

### Debugging, without print

Click to the left of a line number to set a **breakpoint**, then press F5. The program stops there, and you can hover over any variable to see its value. Step over lines one at a time and watch them change.

No editor to hand? Put `breakpoint()` in your code and run it from the terminal. You get a prompt at that line: type a variable name to see it, `n` for the next line, `c` to carry on.

## Reading your first error

Errors look worse than they are. This is what a **traceback** looks like:

```text
Traceback (most recent call last):
  File "main.py", line 9, in <module>
    print(greet(nme))
                ^^^
NameError: name 'nme' is not defined. Did you mean: 'name'?
```

Read it from the bottom. The last line says what went wrong. The line above says where. Everything higher up is how the program got there.

## Common mistakes

- **Installing with `sudo pip`.** It changes the system Python. Newer systems refuse with "externally managed environment", and they're right to.
- **Naming a file after a library.** Call your file `random.py`, and `import random` imports your file. Rename it.
- **Committing `.venv`.** It's large, it contains paths from your machine, and it won't work on anyone else's.
- **Mixing `pip install` into a uv project.** The package appears in `.venv` but not in `pyproject.toml`, so it vanishes the next time the environment is rebuilt. Use `uv add`.

## Where uv isn't the answer

Some teams have settled on Poetry, conda or plain pip with `requirements.txt`. Conda in particular is common in scientific work because it also installs non-Python libraries. The ideas carry over: one environment per project, a file that declares what you need, and a lock file that records what you got. Use what the project already uses.

## Summary

- A virtual environment is a folder. One per project.
- `uv init`, `uv add` and `uv run` cover most days.
- Commit `pyproject.toml` and `uv.lock`. Don't commit `.venv`.
- Read tracebacks from the bottom.

## References

- [The Python tutorial](https://docs.python.org/3/tutorial/), from python.org
- [venv: creation of virtual environments](https://docs.python.org/3/library/venv.html)
- [uv documentation](https://docs.astral.sh/uv/)
- [Status of Python versions](https://devguide.python.org/versions/)
