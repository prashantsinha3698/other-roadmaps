---
title: Python fundamentals
article: The core of Python, one small example at a time
description: Values, strings, decisions, loops, functions and errors. A short example after every idea, then one small program that uses all of them.
phase: 1
level: beginner
minutes: 240
requires: [getting-started]
why: Everything after this assumes you can read a loop and a function without stopping. If you already program in another language, this is the chapter to skim.
objectives:
  - "Store and convert numbers, text and true/false values"
  - "Make decisions and repeat work with `if`, `for` and `while`"
  - "Write functions with clear inputs and outputs"
  - "Handle bad input without crashing"
outcome: You can break a small problem into steps and write a program that survives bad input.
topics: [Variables, Data types, Strings, Numbers, Operators, Conditions, Loops, Functions, Input and output, Type conversion, Error handling, Problem-solving]
related:
  - { to: "chapter:data-structures", why: "Single values are covered here. Next come collections of them." }
checked: 2026-12-15
exercise:
  title: A bill splitter that can't be broken
  goal: "Write a program that splits a restaurant bill, and keeps working whatever the person types."
  steps:
    - "Ask for the total, the tip as a percentage, and the number of people."
    - "Write a function `split_bill(total, tip_percent, people)` that returns the amount each person pays, rounded to 2 decimals. It should not print or ask for anything."
    - "Write a second function that asks for a number and keeps asking until it gets a valid one."
    - "Put them together, and print the result like `Each person pays 412.50`."
  expected: "For 1500, 10 and 4 it prints `Each person pays 412.50`. Typing `abc` or `0` people shows a short message and asks again."
  hints:
    - "`float(\"abc\")` raises `ValueError`. Put only that line inside the `try`."
    - "A `while True:` loop with a `return` inside is a tidy way to repeat until the input is good."
  checklist:
    - "`split_bill` has no `print` or `input` in it"
    - "Zero or negative people can't reach the division"
    - "The output always shows two decimals"
    - "No bare `except:` anywhere"
  challenge: "The shares may not add up to the total because of rounding. Work in whole paise or cents, and give the leftover ones to the first few people."
---

You learn these ideas by typing them, so keep a file open and run each example. Change something before you move on. Getting an error on purpose teaches you more than reading about it.

## Variables are names

A variable is a name that points at a value. You create one by assigning to it.

```python run
price = 250
item = "notebook"
price = price + 50
print(item, price)
```
```text
notebook 300
```

There's no keyword such as `let` or `var`, and no type to declare. Use lower-case words joined by underscores: `unit_price`, not `unitPrice` or `x2`.

## The basic types

```python run
print(type(42))
print(type(3.5))
print(type("hello"))
print(type(True))
print(type(None))
```
```text
<class 'int'>
<class 'float'>
<class 'str'>
<class 'bool'>
<class 'NoneType'>
```

`None` means "no value here". It's what you get from a function that doesn't return anything.

## Numbers and operators

```python run
print(7 / 2)     # division always gives a float
print(7 // 2)    # floor division: rounds down
print(7 % 2)     # the remainder
print(2 ** 10)   # power
print(0.1 + 0.2)
```
```text
3.5
3
1
1024
0.30000000000000004
```

The last line surprises everyone once. Computers store floats in binary, and 0.1 has no exact binary form. It's the same in JavaScript and Java. For money, use whole numbers of the smallest unit, or the `decimal` module.

## Strings

```python run
name = "Meera"
print(f"Hi {name}, you have {3 + 1} messages")
print(name.upper(), len(name), name[0], name[-1])
print("  padded  ".strip())
print("a,b,c".split(","))
print(f"{1234.5:,.2f}")
```
```text
Hi Meera, you have 4 messages
MEERA 5 M a
padded
['a', 'b', 'c']
1,234.50
```

The `f` before the quotes makes it an **f-string**: anything in braces is worked out and inserted. After a colon you can say how to format it. `,.2f` means thousands separators and two decimals.

Strings never change. `name.upper()` gives you a new string and leaves `name` alone.

## Converting between types

Input from a person, a file or a web form arrives as text, even when it looks like a number.

```python run
text = "19"
print(text + "1")
print(int(text) + 1)
print(str(20) + "%")
```
```text
191
20
20%
```

## Conditions

```python run
temperature = 31

if temperature >= 35:
    print("Very hot")
elif temperature >= 28:
    print("Warm")
else:
    print("Comfortable")
```
```text
Warm
```

Indentation isn't decoration here. The four spaces are how Python knows what belongs to the `if`.

Combine tests with `and`, `or` and `not`. Python also lets you write ranges the way you'd say them: `18 <= age < 60`.

Some values count as false on their own: `0`, `""`, `None`, and empty collections. So `if name:` means "if name isn't empty".

## Loops

Use `for` when you have something to go through, and `while` when you're waiting for something to change.

```python run
for letter in "abc":
    print(letter, end=" ")
print()

for number in range(1, 4):
    print(number * number, end=" ")
print()

balance, years = 1000, 0
while balance < 2000:
    balance = balance * 1.10
    years += 1
print(f"Doubled after {years} years")
```
```text
a b c 
1 4 9 
Doubled after 8 years
```

`range(1, 4)` gives 1, 2 and 3. The end is left out, which is the source of most off-by-one bugs. `break` leaves a loop early, and `continue` skips to the next turn.

## Functions

A function is a named piece of work with inputs and an output.

```python run
def discounted(price: float, percent: float = 10) -> float:
    """Return the price after taking off a percentage."""
    return price - price * percent / 100


print(discounted(500))
print(discounted(500, percent=25))
```
```text
450.0
375.0
```

`percent` has a default, so you can leave it out. The `: float` parts are **type hints**. Python doesn't enforce them, but your editor uses them to warn you, and readers use them to understand you.

Notice that the function **returns** a value instead of printing it. That difference matters: you can test a returned value, add it to another, or save it. You can't do anything with a printed one.

## Input and errors

`input()` waits for the person to type, and always gives you a string. Converting it can fail, so plan for that:

```python title="ask.py"
def ask_number(question: str) -> float:
    while True:
        answer = input(question)
        try:
            return float(answer)
        except ValueError:
            print(f"{answer!r} isn't a number. Try again.")
```

```flow LR "What ask_number does each time round"
q[Ask] -> t*[float(answer)]
t -> r+[Return it]: works
t -> m[Show a message]: ValueError
m --> q: try again
```

Two habits are worth building now. Put **only the line that can fail** inside `try`. And name the error you expect. A bare `except:` also hides your own typos, and even stops Ctrl+C from working.

## Putting it together

A classic small problem: given some marks as text, report the average and grade, and skip anything that isn't a number.

```python title="grades.py" run
def parse_marks(text: str) -> tuple[list[float], list[str]]:
    """Split 'a, b, c' into valid marks and the pieces that were skipped."""
    marks, skipped = [], []
    for piece in text.split(","):
        piece = piece.strip()
        try:
            marks.append(float(piece))
        except ValueError:
            skipped.append(piece)
    return marks, skipped


def grade(average: float) -> str:
    if average >= 75:
        return "A"
    if average >= 60:
        return "B"
    return "C"


marks, skipped = parse_marks("72, 81, absent, 64.5")

if marks:
    average = sum(marks) / len(marks)
    print(f"Average {average:.1f}, grade {grade(average)}")
else:
    print("No marks to average")

if skipped:
    print("Skipped:", ", ".join(skipped))
```
```text
Average 72.5, grade B
Skipped: absent
```

How you get there is more useful than the code. Say the problem in plain words. Work one example by hand. Write each step as a comment. Then turn the comments into functions, and check the edges: what if the list is empty? Without `if marks:`, an empty list means dividing by zero.

## Common mistakes

- **`=` and `==`.** One assigns, the other compares. Python refuses `if x = 5`, so you'll find out quickly.
- **Forgetting `return`.** The function runs, then hands back `None`.
- **Comparing text with numbers.** `"10" < "9"` is true, because text is compared character by character.
- **Changing a list while looping over it.** Items get skipped. Build a new list instead.

## Trade-offs

Python lets a name hold a number now and a string later. That's quick for a 20-line script and painful in a 2,000-line program. Type hints are how Python projects deal with it, and [the testing chapter](chapter:testing-quality) shows how to have them checked automatically.

It's also slower than compiled languages for heavy number work in plain loops. For most programs, the time goes on networks and disks, so you won't notice. When you do, libraries such as NumPy do the heavy part in C.

## Summary

- Input is always text. Convert it, and expect the conversion to fail sometimes.
- `for` goes through things, and `while` waits for something.
- Functions should return values. Keep printing at the edges.
- Catch the specific error, around the one line that can raise it.

## References

- [An informal introduction to Python](https://docs.python.org/3/tutorial/introduction.html)
- [More control flow tools](https://docs.python.org/3/tutorial/controlflow.html)
- [Errors and exceptions](https://docs.python.org/3/tutorial/errors.html)
- [Floating point arithmetic: issues and limitations](https://docs.python.org/3/tutorial/floatingpoint.html)
