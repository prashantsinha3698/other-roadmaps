---
title: Command-line chatbot with a budget
description: A chatbot for the terminal that streams, remembers, saves conversations and refuses to spend more than you allow.
problem: "A first chatbot takes ten lines, and hides everything that matters: growing history, rising costs and what happens when the network drops."
usecase: "Any chat feature. The parts you build here, such as history and limits, are the same in a web product."
level: beginner
hours: 6 to 10 hours
requires: [first-api-call]
stack: [Python 3.15, Anthropic SDK, pytest]
requirements:
  - "Answers appear while they're being written"
  - "The conversation is remembered within a session, and can be saved and loaded by name"
  - "Tokens and cost are shown after every answer, and in total"
  - "A daily limit in dollars stops the next request before it's sent"
  - "Ctrl+C stops the current answer, and not the whole program"
  - "Network errors and rate limits lead to a clear message, and the conversation isn't lost"
steps:
  - { title: One question and one answer, text: "Make a single streamed request, and print the usage numbers." }
  - { title: Add memory, text: "Keep a list of messages. Add an answer only when it's complete." }
  - { title: Count the cost, text: "Put prices in a small table with a date next to it. Calculate from the usage that the API returns." }
  - { title: Save and load, text: "Write one JSON file for each conversation. Write to a temporary file first, then rename it, so that a crash can't damage the old one." }
  - { title: Handle failure, text: "Try it with a wrong key, with no network, and with Ctrl+C in the middle of an answer." }
  - { title: Shorten long histories, text: "Beyond a size you choose, drop or summarise the oldest messages. Tell the user when it happens." }
result: "`uv run chat --name travel` continues yesterday's conversation, and shows a line such as “312 in, 88 out, $0.003” after each answer."
tests:
  - "With a fake client, the second request contains the first question and answer"
  - "An interrupted answer isn't added to the history"
  - "The daily limit stops the request before the client is called"
  - "A saved conversation loads unchanged, including emoji and line breaks"
challenges:
  - ["Costs grow with every turn", "The whole history is sent each time. Show the number of input tokens so that you can see it, then shorten or cache."]
  - ["An error leaves two user messages in a row", "Add the user's message and the answer together, after success."]
extensions:
  - "Switch the model with a command during the chat, and compare answers"
  - "Attach a text file or a PDF to a question"
  - "Add a tool, such as a calculator, and go on to chapter 4"
run: ["uv sync", "ant auth login   # or set ANTHROPIC_API_KEY", "uv run chat --name travel --daily-limit 0.50"]
---

## How it fits together

```flow LR "The limit is checked before any money is spent"
you[You] -> loop*[Chat loop]
loop -> limit[Budget check]
limit -> api[Claude API]
api -> out+[Streamed answer]
out -> hist[History|one JSON file]
hist --> loop
api --> cost[Usage and cost]
cost --> limit
```

## Folder structure

```text
chat/
├── pyproject.toml
├── src/chat/
│   ├── cli.py           # input, output, Ctrl+C
│   ├── conversation.py  # messages, saving, shortening
│   ├── budget.py        # prices and the daily limit
│   └── client.py        # the only file that calls the API
└── tests/
```
