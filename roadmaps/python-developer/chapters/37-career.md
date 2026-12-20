---
title: From learner to professional
article: Choosing a direction, showing your work and getting hired
description: Pick a specialisation, build a portfolio that gets read, prepare for each kind of interview, contribute to open source and keep learning afterwards.
phase: 7
level: intermediate
minutes: 360
requires: [git-github, testing-quality, algorithm-patterns]
why: After a year of learning, you can do more than you think, and nobody can see it yet. This chapter is about showing it, in a way that respects the time of the people who decide.
objectives:
  - "Choose a direction by what you enjoy and what's in demand"
  - "Present two or three projects so that they're understood in two minutes"
  - "Prepare for coding, design and behavioural interviews"
  - "Decide which certification, if any, is worth its price for you"
outcome: You have a public profile that you're glad to send, applications that fit, and a plan for the first months in the job.
topics: [Specialisations, Portfolio, README, CV, Open source, Coding interviews, System design interviews, STAR, Certifications, Freelancing, Working with AI tools, Continuous learning]
related:
  - { to: "chapter:algorithm-patterns", why: "What coding interviews ask for, with a method." }
  - { to: "chapter:system-design", why: "What design interviews ask for." }
  - { to: "project:capstone", why: "The project that your applications lead with." }
checked: 2026-12-20
exercise:
  title: Ready to send
  goal: "Prepare everything you need for an application, have it checked by two people, and send the first five."
  steps:
    - "Collect 20 job ads you like. Count which skills appear most often."
    - "Choose your three best projects. Give each a README with a picture, one command to start it, and the decisions you made."
    - "Write a CV of one page. Every line says what came of it."
    - "Record yourself explaining one project in two minutes. Listen to it, and do it again."
    - "Do three practice interviews with another person, or aloud by yourself: coding, design, questions about you."
    - "Send five applications that fit, each with two sentences written only for them."
  expected: "Two people who don't know your projects understand what they do within two minutes, and can start one of them."
  hints:
    - "Ask your testers to think aloud, and don't help them. Where they hesitate, the README needs work."
    - "If you meet about 60% of the requirements, apply."
  checklist:
    - "Every link on your profile works"
    - "There's no tutorial project without something of your own in it"
    - "You can explain every line of your own projects"
    - "You have a list of applications with dates and answers"
  challenge: "Get one small change accepted in an open-source project that you use yourself."
---

## Which direction?

You've now seen most of the fields that use Python. Nobody does all of them. Choose one for the next year, based on which weeks of this roadmap went by fastest.

| Direction | Deepen | Typical proof |
|---|---|---|
| Backend developer | FastAPI or Django, PostgreSQL, system design | Order service with tests and load figures |
| Data engineer | SQL, pipelines, Airflow, dbt, a warehouse | A daily pipeline with checks and a dashboard |
| DevOps or platform engineer | Linux, Terraform, Kubernetes, observability | A repository that builds a complete environment |
| AI engineer | RAG, evaluation, agents, serving models | An assistant with a published test set |
| Data scientist or ML engineer | Statistics, scikit-learn, PyTorch, MLOps | An honest analysis with a clear recommendation |
| Test automation | pytest, Playwright, CI | A test suite for a real open-source project |

Many first jobs are general backend jobs, and that's a good base for any of the others.

## A portfolio that gets read

Someone looks at your profile for perhaps two minutes. They open the pinned repositories, read the start of a README and look at one or two files. So:

- **Three good projects beat thirty started ones.** Archive or hide the rest.
- **At the top of the README:** one sentence on what it does, a picture or a link to try, one command to start it.
- **Then the decisions:** why PostgreSQL, what you tried first, what you'd do differently. That's what distinguishes you from a tutorial, and it's exactly what you'll be asked about.
- **Tests and green CI** are visible at a glance.
- **Commits that tell a story.** Not "fix", "fix2", "final".

Tally, the app you've been extending since the second month, is perfect for this. Its history shows how you've grown.

Write as well. A short post about a problem that took you two days is more convincing than a list of keywords. And it helps the next person.

## The CV

One page. Projects and work first, the list of technologies last. For each line, ask: so what?

- Weak: "Worked with Python, Docker and AWS."
- Better: "Built an import for 100,000 rows a day. Processing time went from 40 minutes to 3."

Only write numbers that you've really measured, since someone will ask. Never claim experience that you don't have. An honest "I've used it in a project, not in production" is a good answer.

## The interview

Most companies combine several kinds:

**Coding.** You solve a problem while someone watches. Use [the method from the algorithms chapter](chapter:algorithm-patterns): repeat the task, ask about special cases, begin with the simple solution, talk while you think, test it. Two problems a day for six weeks is better than ten on a Sunday.

**A task to do at home.** Ask how long it should take, and keep to it. Deliver less, but finished, with tests and a README that says what's missing.

**System design.** [The approach](chapter:system-design) counts, not the perfect picture.

**Python knowledge.** The [interview page](/roadmaps/python-developer/interview) of this roadmap has the questions that are asked again and again. Explain the answers aloud to someone, and don't just read them.

**Questions about you.** Prepare five true stories: a conflict, a mistake, something you're proud of, a time when you had to learn fast, a decision with incomplete information. Tell them in the order situation, task, action, result. Stories from your projects, from university or another job are fine.

And ask questions yourself: How does a change get into production? What happens after a mistake? What will I have done after six months? The answers tell you a great deal.

### Rejections

They're the normal case, also for good people, and often have nothing to do with you. Write down which questions you couldn't answer, and close that gap. If you never get past the CV, change the CV. If you get interviews and no offers, practise interviews.

## Certifications

A certificate doesn't replace a project. It helps in three cases: you're changing careers and need something official, the job ads in your area ask for it, or a date helps you learn.

| Your direction | A sensible order |
|---|---|
| Backend, first job | PCEP or PCAP if you like, then AWS Cloud Practitioner |
| Backend with cloud | AWS Developer Associate |
| DevOps | AWS Solutions Architect Associate, Terraform Associate, then CKAD |
| Getting to know Kubernetes | KCNA, then CKAD |
| AI with Claude | See the [Claude Developer roadmap](chapter:claude-developer/llms-and-claude) |

The [certifications page](/roadmaps/python-developer/certifications) has prices, topics and a plan for each exam. Never use leaked exam questions, called "dumps". They break the rules, can cost you the certificate, and are no help on the first day at work.

## Open source

It's the closest thing to a job before you have one: foreign code, a review, rules. Start small:

1. Take a project that **you use**. Improve an instruction that confused you.
2. Look for issues with the label `good first issue`. Ask before you start.
3. Keep the change small, with a test, and follow the project's style.

Expect that a review takes time, and that something will be criticised. That isn't a rejection. It's the part you learn from.

## Working with AI tools

Coding assistants are part of the job today, and you'll be expected to use them well. What remains yours: understanding the problem, deciding, checking. Only hand in what you can explain. In an interview, ask whether such tools are allowed.

While you're still learning something, write it yourself first, and then ask for a review. If the tool writes it, the tool gets the practice.

## The first months

- Ask questions early. After 30 minutes without progress, describe what you've tried.
- Read more code than you write.
- Make small changes and get them merged. Trust grows from many small things that work.
- Write down how things are set up, and improve the instructions for the next person.

## Freelancing

Python is in demand for automation, scrapers, data clean-up and small internal tools. Begin with a small job at a fixed price for someone you know. Put in writing what's included and what isn't, take part of the money in advance, and find out about tax and insurance before your first invoice.

## Keep going

- Read [What's New in Python](https://docs.python.org/3/whatsnew/) each October.
- Follow a few good sources, such as the Python Weekly newsletter or the talks from PyCon.
- Once a year, learn something that isn't useful straight away. Another language, such as Go or Rust, will change how you write Python.
- Find other people. A local Python group is worth more than another course.

## Common mistakes

- **One more course before you apply.** You're never ready. Apply, and learn what's really asked.
- **The same letter to 200 companies.** Ten that fit bring more.
- **A perfect project that nobody has seen.** Publish it when it works, then improve it.
- **Comparing yourself with people who've been doing it for ten years.** Compare yourself with the person who wrote your first commit.

## Summary

- Choose one direction, and let job ads tell you what to deepen.
- Three finished projects with clear decisions, understood in two minutes.
- Practise each kind of interview, aloud.
- Certificates support projects. They don't replace them.

## References

- [Tech Interview Handbook](https://www.techinterviewhandbook.org/), free
- [Make a README](https://www.makeareadme.com/)
- [Open Source Guides: how to contribute](https://opensource.guide/how-to-contribute/)
- [Python Job Board](https://www.python.org/jobs/)
