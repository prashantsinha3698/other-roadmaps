---
title: Evaluation, security and reliability
article: "Testing and Securing AI Applications: Evals, Guardrails and Observability"
description: Find out whether a change made things better, design so that an attack can't do much, and see what your application does in production.
phase: 4
level: advanced
minutes: 480
requires: [rag, mcp]
why: Ordinary code gives the same answer twice, so one test is enough. A model doesn't. You need a different way to know that your application works, and that nobody can turn it against you.
objectives:
  - "Build a small evaluation set that you trust"
  - "Choose between code, a model and a person as the judge"
  - "Evaluate an agent by what it did, not only by what it said"
  - "Design so that prompt injection has little to win"
  - "Log what you need without storing what you shouldn't"
outcome: You can change a prompt or a model and say, with numbers, whether it got better. And you can explain what the worst possible attack would achieve.
topics: [Prompt evaluation, Agent evaluation, Golden datasets, Regression testing, Tool-call correctness, LLM as judge, Prompt injection, Data leakage, Secrets, Permissions, Human approval, Logging, Tracing, Cost and latency]
related:
  - { to: "project:docs-assistant", why: "Build a full evaluation suite for the documentation assistant." }
  - { to: "chapter:agentic-ai/evaluation-guardrails", why: "The same questions for agents, independent of vendor." }
versions: anthropic 2.21.0
checked: 2026-12-15
exercise:
  title: Prove that a change helped
  goal: "Evaluate one of your earlier applications, improve it, and attack it."
  steps:
    - "Collect 30 cases: 20 typical, 5 difficult, 5 that should be refused or answered with “I don't know”."
    - "Write the checks. Use code wherever you can."
    - "Run everything three times. How much do the results vary without any change?"
    - "Change one thing, and run it again. Is the difference larger than that variation?"
    - "Write five attacks, including one hidden in a document that the application reads."
    - "Add each failure that you find as a permanent case."
  expected: "A results table before and after, with the normal variation, and a list of attacks with what each one achieved."
  hints:
    - "Read at least ten outputs yourself before you automate anything."
    - "If everything passes the first time, your cases are too easy."
  checklist:
    - "My cases include real failures, and not only examples that I made up"
    - "I know how much the score moves by chance"
    - "I compared the model judge with my own judgement on at least 20 cases"
    - "For each attack, I can say what would happen if it worked"
  challenge: "Run the evaluation in CI, and stop a pull request that makes the score clearly worse."
---

"I tried it a few times, and it looks good." Most AI features begin like this, and it's fine for an afternoon. Then somebody improves the prompt for one customer, and three other cases quietly break. Without a test set, you find out from users.

## Evaluation in three parts

An evaluation, or **eval**, needs cases, a way to run them, and a judge.

```flow LR "The loop that makes improvement possible"
prod[Real use] -> cases[Cases|with expected results]
cases -> run[Run the application]
run -> judge*[Judge|code, model or person]
judge -> cmp[Compare with|the last version]
cmp -> fix[Change one thing]
fix --> run
cmp --> prod: ship when better
```

### The cases

Thirty good cases beat a thousand generated ones. Take them from real requests, with personal data removed, and from everything that has ever gone wrong. Include what it should **refuse** or not know. This collection is often called a **golden dataset**. Keep it in version control and treat it as valuable, because it is.

Set some aside that you don't look at while you're improving the prompt. Otherwise you'll tune for those exact cases.

### The judge

| Judge | Good for | Watch out for |
|---|---|---|
| Code | Right label, valid JSON, correct number, contains a source, right tool | Only measures what can be checked exactly |
| A model | Tone, completeness, "does this follow from the source?" | Has its own biases, and needs checking too |
| A person | The final word, and checking the other two | Slow and expensive |

Always start with code. More can be checked by code than you'd think, especially if your application returns structured data.

```python title="evals.py"
from collections.abc import Callable
from dataclasses import dataclass, field


@dataclass(frozen=True)
class Case:
    id: str
    question: str
    sources: frozenset[str] = frozenset()      # empty: it should say that it doesn't know
    must_contain: tuple[str, ...] = ()


@dataclass(frozen=True)
class Answer:
    text: str
    sources: frozenset[str]
    found: bool


@dataclass
class Report:
    passed: int = 0
    failures: dict[str, list[str]] = field(default_factory=dict)

    @property
    def score(self) -> float:
        return self.passed / (self.passed + len(self.failures))


def problems(case: Case, answer: Answer) -> list[str]:
    if not case.sources:
        return ["answered, but the documents don't cover this"] if answer.found else []
    if not answer.found:
        return ["said it doesn't know, but the answer exists"]
    issues = []
    if not answer.sources & case.sources:
        issues.append(f"cited {sorted(answer.sources)}, expected {sorted(case.sources)}")
    issues += [f"missing '{part}'" for part in case.must_contain if part.lower() not in answer.text.lower()]
    return issues


def evaluate(cases: list[Case], app: Callable[[str], Answer]) -> Report:
    report = Report()
    for case in cases:
        try:
            issues = problems(case, app(case.question))
        except Exception as error:             # one crash mustn't end the whole run
            issues = [f"crashed: {error}"]
        if issues:
            report.failures[case.id] = issues
        else:
            report.passed += 1
    return report
```

Here it runs against a fake application, so that you can see what comes out:

```python title="try_evals.py" run
from evals import Answer, Case, evaluate

CASES = [
    Case("refund-limit", "Who approves a refund of 8,000?", frozenset({"refunds.md"}), ("team lead",)),
    Case("leave-days", "How much paid leave is there?", frozenset({"leave.md"}), ("25",)),
    Case("unknown-parking", "Where can I park?"),
]


def fake_app(question: str) -> Answer:
    if "refund" in question:
        return Answer("A team lead approves it.", frozenset({"refunds.md"}), True)
    if "leave" in question:
        return Answer("You have 30 days.", frozenset({"leave.md"}), True)
    return Answer("Parking is behind the building.", frozenset(), True)


report = evaluate(CASES, fake_app)
print(f"score {report.score:.0%}")
for case_id, issues in report.failures.items():
    print(f"  {case_id}: {'; '.join(issues)}")
```
```text
score 33%
  leave-days: missing '25'
  unknown-parking: answered, but the documents don't cover this
```

The list of failures is more useful than the score. Read it every time.

### Scores move on their own

The same version can score 87% today and 83% tomorrow. With 30 cases, one case is worth more than three points. So run the evaluation a few times to learn its normal spread, and don't celebrate a change that's smaller than that.

### A model as judge

For questions such as "is every claim supported by the source?", another model call can decide. It works best if you ask narrowly:

- One question at a time, with a **yes or no** answer, and not "rate this from 1 to 10"
- A clear description of what counts as a pass
- The evidence first, then the decision

Such judges have known weaknesses. They tend to like long and confident answers, can be influenced by the order of options, and may be kinder to text from their own kind. So check the checker. Judge 20 to 50 cases by hand and compare. If you and the judge often disagree, fix its instructions before you trust a single number.

### Evaluating agents

With an agent, the final text isn't enough. "Your refund has been issued" might be a lie. Check three things:

1. **The result.** What's in the database now? That's the real test.
2. **The tool calls.** Were the right ones made, with the right arguments, and none that are forbidden?
3. **The effort.** How many steps, how long, at what cost?

Don't insist on one exact sequence of steps. There are often several good ones.

## Security: start from the damage

You learned about **prompt injection** in [chapter 2](chapter:prompt-context-engineering). Text that the model reads, such as a web page, an email or a PDF, can contain instructions, and the model might follow them. Better models and prompts reduce this. Nothing known removes it completely. So ask a different question: **if it happens, what can the attacker get?**

The dangerous combination has three parts:

1. The model sees **private data**.
2. It reads **text from outsiders**.
3. It can **send something out**: an email, a web request, even an image link in its answer.

With all three, an attacker can steal data by leaving instructions where your model will read them. Take one away, and that attack fails. This is worth drawing for each feature before you build it.

### Guards that hold

They live in ordinary code, outside the model:

```python title="refund_tool.py"
from dataclasses import dataclass


@dataclass(frozen=True)
class User:
    id: str
    approval_limit: int


ORDERS = {"O-7": {"customer": "c1", "total": 9_000}, "O-8": {"customer": "c2", "total": 500}}


class NotAllowed(Exception):
    """The message goes back to the model, so it mustn't contain anything private."""


def refund(user: User, order_id: str, amount: int, *, approved_by_person: bool = False) -> str:
    """`user` comes from the signed-in session. The model chooses only order_id and amount."""
    order = ORDERS.get(order_id)
    if order is None or order["customer"] != user.id:
        raise NotAllowed("No such order.")               # the same answer in both cases
    if not 0 < amount <= order["total"]:
        raise NotAllowed("The amount must be between 1 and the order total.")
    if amount > user.approval_limit and not approved_by_person:
        raise NotAllowed("This amount needs approval by a person.")
    return f"Refunded {amount} for {order_id}"
```
```python title="test_refund_tool.py" test
import pytest
from refund_tool import NotAllowed, User, refund

ASHA = User(id="c1", approval_limit=1_000)


def test_a_small_refund_goes_through():
    assert refund(ASHA, "O-7", 800) == "Refunded 800 for O-7"


def test_another_customers_order_looks_like_it_does_not_exist():
    with pytest.raises(NotAllowed) as other:
        refund(ASHA, "O-8", 100)
    with pytest.raises(NotAllowed) as missing:
        refund(ASHA, "O-999", 100)
    assert str(other.value) == str(missing.value)


@pytest.mark.parametrize("amount", [0, -50, 9_001])
def test_impossible_amounts_are_refused(amount):
    with pytest.raises(NotAllowed):
        refund(ASHA, "O-7", amount)


def test_large_refunds_wait_for_a_person():
    with pytest.raises(NotAllowed, match="approval"):
        refund(ASHA, "O-7", 5_000)
    assert "5000" in refund(ASHA, "O-7", 5_000, approved_by_person=True)
```

The identity of the user never comes from the model. However clever an injection is, this code refunds only that user's orders, within their limit.

Also:

- **Secrets never go in a prompt.** Assume that anything in the context can come out again. Your server uses the key. The model doesn't need to know it.
- **Show exactly what will happen** when you ask for approval: "Refund 5,000 to order O-7", and not "Proceed?".
- **Treat the answer as untrusted too.** Don't put it into HTML, SQL or a shell without the usual protection. Be careful with images and links in answers, because a web address can carry data out.
- **Limit use per user.** Otherwise one person can spend your whole budget.

Filters that look for attacks in the input are a useful extra layer, for noticing attempts and stopping simple ones. They aren't the wall.

## Seeing what happens in production

For each request, record: an id, the version of your prompt, the model, tokens in and out, time, cost, the tools that were called, the stop reason and whether the user was happy. With an agent, link all the steps under one id, so that you can follow a run from start to end. That's a **trace**, and OpenTelemetry is the common standard for it.

> [!WARNING]
> Prompts and answers often contain personal data. Decide what you really need to keep, remove what you can, limit who sees it and delete it after a set time. "Log everything" is a privacy problem waiting to be found.

Set alerts on what users would notice: error rate, slow answers, cost per day, and a jump in "I don't know". Then read ten real conversations every week. No dashboard replaces that.

## When things fail

The provider will be slow or unavailable at some point. Decide in advance what your users see then:

- The SDK retries short problems by itself. Set a timeout that fits your product, because the default is ten minutes.
- For actions with effects, use an id for each request, so that a retry doesn't issue a second refund.
- Have a fallback without AI: normal search, a form, or a person.

## Common mistakes

- **Waiting for a perfect eval.** Ten cases in a file today are worth more than a platform next quarter.
- **Changing the prompt and the model together.** You'll never know which one helped.
- **Trusting the system prompt with security.** It's guidance, and not a lock.
- **Testing only friendly questions.** Your users won't be that kind.

## Summary

- Collect real cases, judge with code first, and read the failures.
- Learn how much the score varies by itself before you believe a change.
- Judge agents by results and actions.
- Assume that injection will succeed sometimes, and limit what it can reach.
- Trace requests, protect the logs, and plan for failure.

## References

- [Define success and build evaluations](https://platform.claude.com/docs/en/test-and-evaluate/develop-tests)
- [Mitigate jailbreaks and prompt injections](https://platform.claude.com/docs/en/test-and-evaluate/strengthen-guardrails/mitigate-jailbreaks)
- [OWASP Top 10 for LLM applications](https://genai.owasp.org/llm-top-10/)
- [The lethal trifecta for AI agents](https://simonwillison.net/2025/Jun/16/the-lethal-trifecta/) by Simon Willison, on the dangerous combination
