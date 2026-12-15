# Architecture plan

Audited on 15 December 2026, from source for all three existing apps (not from screenshots).

## What exists

| App | Stack | Repository | Serves |
|---|---|---|---|
| Main site | Next.js 16.3 App Router, React 19, plain CSS with custom properties, `marked` | `prashantsinha-dev` | `prashantsinha.dev`, and it owns path routing |
| Salesforce Mastery | Hand-built single HTML page (`build.py` + vanilla JS), hash routes | `salesforce-roadmap` | `/roadmaps/salesforce`, proxied by the main site |
| Portfolio | Next.js 16, React 19, framer-motion | `portfolio` | `portfolio.prashantsinha.dev` (separate subdomain, not involved here) |

Neither existing app uses Tailwind. Neither has a database. The Salesforce roadmap keeps progress in `localStorage`.

## Decisions

| Decision | Why |
|---|---|
| **Next.js App Router, TypeScript, plain CSS** | Same stack and conventions as the main site, so one person can maintain all of it. Every page is prerendered to static HTML. |
| **One app, one content folder per roadmap** (`roadmaps/<slug>/`) | Adding a fourth roadmap means adding a folder. No route, component or config in this repo names a roadmap. |
| **Content in Markdown + YAML, validated with Zod at build time** | No CMS. A typo in a prerequisite, a video id or an internal link fails the build instead of reaching a reader. |
| **Real pages instead of hash routes** | The Salesforce app is one page with `#ch-2` routes. Separate URLs let each chapter be indexed, shared and linked across roadmaps. |
| **`basePath: "/roadmaps"`** | Pages, scripts, fonts and images all live under `/roadmaps/…`, so they cannot collide with the main site's `/_next/…`. See `ROUTING_PLAN.md`. |
| **Progress in `localStorage`, one key per roadmap** | Same model as Salesforce: no account, no server, no tracking. |
| **Diagrams from a small text format, laid out at build time** | Readable in Git, follows light/dark, and ships no diagram library to the browser. |
| **Highlighting at build time (Shiki)** | Zero client JavaScript for code blocks. |

## What is reused from Salesforce, and what is not

Reused as ideas: the numbered trail, weeks as units of work rather than calendar weeks, "watch / read / do / quiz" tasks that stay in sync across pages, timestamps into long videos, quizzes that explain themselves, backup codes, and the left rail with overall progress.

Not reused: its code (vanilla JS that renders from globals), its four phase colours (the main site's palette wins), and its size. These curricula are 9 to 14 weeks, not 31.

## Folder map

```
roadmaps/<slug>/          everything a roadmap says
  roadmap.yaml            title, audience, phases, weeks, learner tracks
  chapters/NN-<slug>.md   front matter + article
  quizzes/<slug>.yaml     questions; every option has its own explanation
  projects/NN-<slug>.md   brief, requirements, steps, tests
  videos.yaml             verified metadata + which part to watch for which chapter
  resources.yaml          docs and courses, mapped to chapters
  interview.yaml          interview questions
  briefs.yaml             ideas for original videos (not published on the site)
  certifications.yaml     optional
  guides/*.md             optional extra pages
roadmaps/glossary.yaml    shared terms
src/lib/                  loading, validation, Markdown, diagrams, progress
src/components/           UI
src/app/[roadmap]/        one set of routes for every roadmap
tools/                    content checks, code-sample runner, share images
```

## Potential conflicts, and how they are handled

| Risk | Handling |
|---|---|
| Two Next.js apps both serving `/_next/*` on one domain | `basePath` moves ours to `/roadmaps/_next/*` |
| Our routes shadowing `/roadmaps` or `/roadmaps/salesforce` | The main site's rewrites name each new roadmap explicitly. There is no `/roadmaps/:path*` rule. |
| Shared `localStorage` origin | Keys are `roadmap_claude_progress`, `roadmap_agentic_ai_progress`, `roadmap_python_progress`. The Salesforce keys are never read or written. |
| Shared theme | Uses the same `theme` key and `data-theme` attribute as the main site and Salesforce, so a choice made in one carries over. |
| Vercel URL indexed as a duplicate | Every page's canonical is the `prashantsinha.dev` URL. |
