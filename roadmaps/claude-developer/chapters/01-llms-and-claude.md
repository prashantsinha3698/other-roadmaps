---
title: LLMs and the Claude ecosystem
article: Understanding LLMs and the Claude Ecosystem as a Developer
description: What a language model does, why it makes things up, what tokens and context windows cost you, and how to choose a Claude model.
phase: 1
level: beginner
minutes: 240
requires: []
why: Most problems in AI apps come from expecting a model to behave like a database or a function. Half a day on how it really works saves weeks later.
objectives:
  - "Explain how a model produces text, one token at a time"
  - "Estimate tokens and cost before you build"
  - "Recognise the jobs that a model is bad at"
  - "Choose a model by testing, not by reputation"
outcome: You can say which parts of an idea suit a language model, what they'd cost, and which model to try first.
topics: [Generative AI, Large language models, Tokens, Context windows, Sampling, Hallucinations, Limitations, Claude models, Claude ecosystem, Model selection, Other providers, Responsible use]
related:
  - { to: "chapter:agentic-ai/llms-and-agents", why: "The same basics without a vendor, then straight on to agents." }
  - { to: "chapter:python-developer/getting-started", why: "Install Python first if you haven't." }
versions: Model names and prices from Anthropic's documentation
checked: 2026-12-15
exercise:
  title: Same task, three models
  goal: "Compare how different models handle one task you care about, and write down what you'd use each for."
  steps:
    - "Choose a task with a clear right answer, such as pulling dates out of messy emails. Prepare five inputs, one of them awkward."
    - "Write down what a good answer looks like **before** you run anything."
    - "Run all five through at least two Claude models in the Console's Workbench, and one model from another provider if you have access."
    - "Put the results in a table: correct or not, length, time, and cost."
    - "Write three sentences: which one you'd pick, why, and what would change your mind."
  expected: "A table of at least 10 results, and a choice that you can defend with them."
  hints:
    - "If all models get everything right, your task is too easy. Make the awkward input worse."
    - "Run one input three times on the same model. How much do the answers differ?"
  checklist:
    - "I wrote the expected answers first"
    - "Every model got exactly the same input"
    - "I looked at where each one failed, not only at the score"
  challenge: "Add an input with a false statement in it, such as a meeting on 31 June. Which models point it out?"
---

A large language model does one thing: given some text, it predicts what comes next. That sounds too simple to be useful, and most of its strengths and nearly all of its odd failures follow from it.

## Text in, next piece out

During training, a model sees an enormous amount of text and adjusts billions of numbers until it's good at predicting the next piece. Further training teaches it to follow instructions and hold a conversation. After that the numbers are fixed. It doesn't learn from your chats as they happen.

When you send a question, the model works out a probability for every possible next piece, picks one, adds it to the text, and starts again.

```flow LR "The whole loop, repeated for every token"
text[Text so far] -> model*[Model]
model -> probs[A probability|for each next token]
probs -> pick[Pick one]
pick --> text: add it, repeat
pick -> out+[Answer]
```

You can build a toy version in a few lines. This one counts which word follows which, and it's a fair picture of the idea:

```python title="toy_model.py" run
import random
from collections import Counter, defaultdict

TEXT = "the cat sat on the mat . the cat ate the fish . the dog sat on the cat ."

following: defaultdict[str, Counter[str]] = defaultdict(Counter)
tokens = TEXT.split()
for current, upcoming in zip(tokens, tokens[1:]):
    following[current][upcoming] += 1

total = sum(following["the"].values())
print("after 'the':", {word: round(n / total, 2) for word, n in following["the"].most_common()})

random.seed(4)
word, sentence = "the", ["the"]
while word != "." and len(sentence) < 12:
    options = following[word]
    word = random.choices(list(options), weights=options.values())[0]
    sentence.append(word)
print(" ".join(sentence))
```
```text
after 'the': {'cat': 0.5, 'mat': 0.17, 'fish': 0.17, 'dog': 0.17}
the cat sat on the cat ate the fish .
```

Look at that sentence. Every step was likely, and the whole is nonsense. A real model looks at far more than the previous word, so it's vastly better than this. But "each step looks plausible" still isn't the same as "the whole is true".

## Hallucination isn't a bug in one model

A model has no separate store of facts to look things up in. If you ask about something that it never saw, or saw only rarely, it still produces the most plausible continuation. The result can be a function that doesn't exist, or a court case nobody filed, written in the same confident tone as the truth.

Newer models do this less, and they say "I don't know" more often. None of them has stopped. So design for it:

- **Give it the facts.** Put the document in the prompt, and ask for answers from that document only.
- **Give it tools.** For today's date, arithmetic or live data, let it call your code.
- **Check what can be checked.** Does the function exist? Does the quoted sentence appear in the source?
- **Keep a person in the loop** where a wrong answer costs real money or harms someone.

## Tokens: the unit you pay for

Models don't read letters or words. They read **tokens**, which are common chunks of text. A short English word is often one token, and a rare word may be several. Code, and many languages other than English, usually need more tokens for the same meaning.

That explains a few oddities. Asking a model to count the letters in a word is harder than it looks, because it doesn't see letters. And it sets the price: you pay for each token that you send and each one you get back. Output costs more than input, and the model's own thinking counts as output.

Anthropic's documentation puts one million tokens at roughly 555,000 English words for its current tokenizer, which is about 1.8 tokens per word. For anything that matters, use the free [token counting endpoint](https://platform.claude.com/docs/en/build-with-claude/token-counting) instead of guessing.

## The context window

The **context window** is everything the model can see for one answer: your instructions, the conversation so far, documents, tool results, and the answer it's writing. Current Claude models have a window of one million tokens.

Two things surprise people:

1. **The API has no memory.** A "conversation" is your program sending the whole history again each time. Long chats get slower and cost more.
2. **Bigger isn't automatically better.** A model can miss a detail that's buried in a mass of irrelevant text. [The next chapter](chapter:prompt-context-engineering) is largely about choosing what to leave out.

## Randomness, and where temperature went

Because the next token is picked from probabilities, the same question can give different answers. Many model APIs have a **temperature** setting for this: low values stick to the likeliest token, and high values take more chances. You'll see it in nearly every older tutorial.

Claude's API has dropped it. In the current API version, dated 2026-10-21, a request with `temperature`, `top_p` or `top_k` gets an error. You steer with instructions, and with the **effort** setting, which controls how much work the model puts in. Other providers still offer temperature.

Whichever API you use, don't expect identical output twice, even at temperature zero. Test for what must be true of an answer, not for an exact string.

## The Claude models

At the time of checking, there were four current models:

| Model | Anthropic describes it as suited to | Input / output, per million tokens |
|---|---|---|
| Haiku 5.5 | High-volume, fast tasks: sorting, extracting, routing | from $0.10 / $0.50 |
| Sonnet 5.5 | Balance of speed and intelligence | $2 / $10 |
| Opus 5.5 | Long-running coding and knowledge work, and the suggested starting point | $4 / $20 |
| Fable 5.2 | The most demanding reasoning and long tasks | $8 / $40 |

Prices and names change, so check the [models page](https://platform.claude.com/docs/en/about-claude/models/overview) before you plan around them.

```python title="estimate.py" run
PRICES = {"haiku-5.5": (0.10, 0.50), "sonnet-5.5": (2, 10), "opus-5.5": (4, 20)}


def monthly_cost(model: str, requests_per_day: int, tokens_in: int, tokens_out: int) -> float:
    price_in, price_out = PRICES[model]
    per_request = (tokens_in * price_in + tokens_out * price_out) / 1_000_000
    return per_request * requests_per_day * 30


for model in PRICES:
    print(f"{model:<11} ${monthly_cost(model, 2_000, 1_500, 300):>8,.2f} a month")
```
```text
haiku-5.5   $   18.00 a month
sonnet-5.5  $  360.00 a month
opus-5.5    $  720.00 a month
```

The same feature can cost $18 or $720. That makes "is the small one good enough?" worth an afternoon of testing.

### How to choose

Start with a strong model, to find out whether the task is possible at all. Once you have test cases, try cheaper models and see where they begin to fail. Going the other way wastes time, because you can't tell whether the model or your prompt is the problem.

Public benchmarks tell you which models to try. They can't tell you how one does on *your* invoices.

## What "Claude" can mean

| Name | What it is | Who it's for |
|---|---|---|
| Claude apps | The chat on the web, desktop and phone | Anyone |
| Claude API | The service your program calls | Developers. [Chapter 3](chapter:first-api-call) |
| Claude Code | A coding agent that works in your project | Developers. [Chapter 6](chapter:claude-code) |
| Agent SDK | Claude Code's engine as a library | Building your own agents. [Chapter 9](chapter:agent-sdk) |
| MCP | An open standard for connecting tools to AI apps | [Chapter 10](chapter:mcp) |

A subscription to the chat app and an API account are billed separately, so paying for one doesn't automatically cover the other. Claude is also offered through Amazon, Google and Microsoft's clouds, sometimes with different features or prices.

### And the alternatives?

OpenAI, Google and others offer strong models with much the same abilities: chat, tools, images and structured output. There are also open-weight models, such as Llama, Qwen and Mistral's, which you can run on your own hardware. Compare them on your test cases, price, where your data may go, and what your company already has an agreement for. Rankings change every few months, so keep the model name in your settings, not spread through the code.

## Where a model is the wrong tool

- **Exact calculation or counting.** Let it call code.
- **Rules that must always hold.** If a discount may never go above 20%, write an `if`.
- **Anything you can't check**, where being wrong is expensive.
- **Simple lookups.** A database query is faster, cheaper and right.

## Using it responsibly

Don't send personal or confidential data without checking what your agreement allows. Tell people when they're talking to an AI or reading something that it wrote. Test with names, languages and situations different from your own, because training data contains the world's biases. And keep a person responsible for decisions about people, such as hiring, credit or health.

## Common mistakes

- **Asking a model about itself.** It often doesn't know its own version or limits. Read the documentation.
- **Testing with one good example.** Try it ten times, with messy input.
- **Treating a long, polished answer as a correct one.** Style and truth are separate.

## Summary

- A model predicts the next token. Plausible and true aren't the same.
- You pay per token, and the API remembers nothing between calls.
- Start strong, build test cases, then look for the cheapest model that passes.
- Give it facts and tools, and check the result.

## References

- [Models overview](https://platform.claude.com/docs/en/about-claude/models/overview) and [pricing](https://platform.claude.com/docs/en/about-claude/pricing)
- [Context windows](https://platform.claude.com/docs/en/build-with-claude/context-windows)
- [Reducing hallucinations](https://platform.claude.com/docs/en/test-and-evaluate/strengthen-guardrails/reduce-hallucinations)
- [Attention Is All You Need](https://arxiv.org/abs/1706.03762), the 2017 paper behind today's models
