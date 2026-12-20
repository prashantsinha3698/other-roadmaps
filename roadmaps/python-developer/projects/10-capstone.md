---
title: "Capstone: your own product"
description: Something you've designed, built, deployed and measured yourself, used by at least three real people. Your applications lead with this.
problem: "So far, someone else wrote the requirements. At work, half the job is finding out what's really needed, and what you can leave out."
usecase: "A problem that you or people around you really have. A club, a small business, a hobby or your family is a better source of ideas than a list on the internet."
level: advanced
hours: 40 to 60 hours
requires: [fastapi, sql-postgresql, docker-in-depth, ci-cd, observability, system-design]
stack: [Your choice, with a reason for each part]
requirements:
  - "One page that says who it's for, what it does and what it deliberately doesn't do"
  - "At least three areas of this roadmap, for example API, data and cloud, or API, RAG and monitoring"
  - "Online with HTTPS, and deployed automatically"
  - "Tests for what must never go wrong, and an honest list of what isn't tested"
  - "At least three people have used it without your help, and something changed because of what they said"
  - "Logs and one number that show whether it's used and whether it works"
steps:
  - { title: Talk to three people, text: "Ask what they do today, not whether they like your idea. Write down their words." }
  - { title: Write the one page, text: "Problem, users, the three most important functions, what's left out, and how you'll know that it helps." }
  - { title: Design it, text: "Use the method from [the system design chapter](chapter:system-design): numbers, data, the simplest version. Write down three decisions, each with the alternative you rejected." }
  - { title: Put a tiny version online in week one, text: "One function from end to end, deployed. It may be ugly. From here on, something always works." }
  - { title: Build in small steps, text: "One pull request for each change, with a description, even if you work alone. Review it the next day with fresh eyes." }
  - { title: Let people use it, text: "Watch, say nothing, take notes. Then fix the three worst things, not your favourite ones." }
  - { title: Tell its story, text: "A README with a picture, a two-minute video, and a post about the hardest problem." }
result: "A link that you can send to anyone, a repository that explains itself, and a story that you can tell in two minutes: the problem, what you built, what went wrong, what you learned."
tests:
  - "A stranger can start the project on their own computer by following the README"
  - "You can delete the production environment and rebuild it, with its data from a backup"
  - "The most important function has a test that would fail if it broke"
  - "Someone who isn't a developer can say what it's for after 30 seconds on the page"
challenges:
  - ["The idea grows every day", "Keep a list called “later”. Only what one of your three people asked for moves from there into the plan."]
  - ["No ideas", "Write down for one week whenever somebody says “I have to do this by hand every time”."]
  - ["Personal data", "Collect as little as possible, explain what you store and why, and build the delete button first."]
extensions:
  - "Ask an experienced developer for a code review, and write about what you changed"
  - "Offer it to a wider group, with a page where people can give feedback"
  - "Take a certification that matches the technology you used"
run: ["docker compose up --build   # whatever you choose, it should be one command"]
---

## How it fits together

There's no finished diagram this time, since that's your job. This is how the weeks could look:

```flow LR "Something is online from the first week"
talk[Listen|3 conversations] -> page[One page|and a design]
page -> tiny*[Tiny version|online in week one]
tiny -> use[People use it]
use -> fix[Fix the worst]
fix --> use: again
fix -> tell+[Tell the story]
```

Some directions, if you're stuck. Each combines several parts of the roadmap:

- **Bookings for a small business:** API, transactions, reminders, payments in test mode.
- **An assistant for a club's documents:** document import, RAG with sources, permissions.
- **Price or availability watcher:** scheduled jobs, polite requests that follow a site's rules, notifications, charts.
- **Meter readings from photos:** OpenCV, a queue, a dashboard, an alert for unusual values.
- **Open data for your city:** a daily pipeline, checks, a public API and a map.

## Folder structure

Use what has worked in your earlier projects. Add one folder:

```text
your-product/
├── README.md
├── docs/
│   ├── one-page.md       # who, what, and what not
│   ├── decisions/        # 001-database.md, 002-hosting.md
│   └── feedback.md       # what people said, and what you changed
├── src/
├── tests/
└── infra/
```
