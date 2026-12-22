# Other Roadmaps

Three free learning paths, served at `prashantsinha.dev/roadmaps/`:

| Roadmap | Path | Contents |
|---|---|---|
| Claude Developer & AI Engineering | `/roadmaps/claude-developer` | 14 weeks, 13 chapters, 8 projects, preparation for 5 exams |
| Agentic AI & MCP Developer | `/roadmaps/agentic-ai` | 12 weeks, 12 chapters, 6 projects, an architecture guide |
| Python Developer | `/roadmaps/python-developer` | 52 weeks, 37 chapters, 10 projects, preparation for 7 exams |

**Live:** [prashantsinha.dev/roadmaps](https://prashantsinha.dev/roadmaps)

The overview page at `/roadmaps` belongs to the main site (`prashantsinha-dev`), and the Salesforce roadmap is a separate app ([`salesforce-roadmap`](https://github.com/prashantsinha3698/salesforce-roadmap)).

## Run it

Needs Node 22.18 or later.

```bash
npm install
npm run dev        # http://localhost:3100/roadmaps
```

No environment variables, accounts or keys. `NEXT_PUBLIC_SITE_URL` is optional, and changes the domain in canonical links.

## How it's built

- Next.js (App Router), TypeScript and plain CSS. Every page is static.
- Content is Markdown and YAML in `roadmaps/<slug>/`, checked against `src/lib/schema.ts` during the build. A wrong field or a broken internal link fails the build, and the message names the file.
- Progress, quiz answers and bookmarks stay in the reader's browser, under one key per roadmap. There's no server. Visits are counted with Google Analytics, only on prashantsinha.dev, by the main site's `analytics.js`.
- Diagrams are written as text, and drawn as SVG during the build.

```text
roadmaps/<slug>/     roadmap.yaml, chapters/, quizzes/, projects/, videos, resources, interview questions
roadmaps/glossary.yaml
src/app/[roadmap]/   pages, the same for every roadmap
src/components/      shared interface parts
src/lib/             content loading, progress rules, search, diagrams
tools/               checks and generators
tests/               unit and content tests
```

## Commands

| Command | What it does |
|---|---|
| `npm test` | Content, progress, backup, search, diagrams, and what the last build produced |
| `npm run lint`, `npm run typecheck`, `npm run build` | The usual |
| `npm run check:links` | Requests every outside link, and asks YouTube about every video |
| `npm run check:code` | Runs or type-checks the Python samples. Needs the setup below |
| `npm run audit` | Writes `RESOURCE_AUDIT.md` from the content |
| `npm run share` | Draws the link preview images with headless Chrome |

`check:code` uses a Python environment in `.lab`:

```bash
python3 -m venv .lab && .lab/bin/pip install -r tools/lab-requirements.txt
```

It runs complete samples and compares what they print with the article. Samples that need an API key or a server are type-checked against the real library, and never called.

## Change the content

Read `docs/CONTENT_GUIDE.md`. It also explains how to add a fourth roadmap, which needs a folder here and one entry in the main site.

`briefs.yaml` holds ideas for videos that don't exist yet. They aren't shown on the site.

## Deployment

It's its own Vercel project. The main site forwards the three paths to it. **Don't add `prashantsinha.dev` to this project.** Steps, checklist and rollback are in `ROUTING_PLAN.md`.

## Search engines and AI assistants

| Address, under each roadmap | What it's for |
|---|---|
| `/sitemap.xml` | Every page with the date it was last checked |
| `/llms.txt` | Index of chapters and projects, with links ([llmstxt.org](https://llmstxt.org)) |
| `/llms-full.txt` | Every week, article, project and interview question in one file |
| `/share.png` | Link preview image |

All but the image are made from the content on each build. There's no `robots.txt` here, because crawlers only read the one at the root of a domain. The main site serves it, and it lists these sitemaps.

## More

- `ARCHITECTURE_PLAN.md`: why it's built this way
- `DESIGN_ALIGNMENT.md`: what it shares with the main site
- `RESEARCH_SOURCES.md`: versions and sources, with dates
- `RESOURCE_AUDIT.md`: every video and resource

## License

[MIT](LICENSE) © 2026 Prashant Sinha. It covers the code and the written content in this repository: use, change and share them, and keep the copyright notice. It doesn't cover the videos, documentation and courses the roadmaps link to, which belong to their creators, or product names and trademarks.

Independent study material. Not affiliated with, or endorsed by, Anthropic, OpenAI, LangChain, Salesforce, AWS, Microsoft, Google, HashiCorp, the Linux Foundation, the Python Institute or the Python Software Foundation.
