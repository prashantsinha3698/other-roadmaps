# Research sources

What the content is based on, checked on **15 December 2026**, and for the larger Python roadmap on **20 December 2026**. Single links and videos are in `RESOURCE_AUDIT.md`. Sources for one article are listed at its end.

Order of trust: vendor documentation, official training, official repositories, changelogs, established educators, community.

## Versions

From PyPI, npm and the projects' release pages. Code samples were run or type-checked against these (see the README).

| What | Version | Released | Used in |
|---|---|---|---|
| Python | 3.15.3 | 2026-12-08 | All three |
| uv | 0.13.15 | 2026-12-12 | All three |
| pytest | 9.2.0 | 2026-10-27 | All three |
| Ruff | 0.17.7 | 2026-12-10 | Python |
| FastAPI | 0.168.1 | 2026-12-14 | Python, Claude, Agentic |
| Pydantic | 2.14.4 | 2026-11-19 | All three |
| SQLAlchemy | 2.1.10 | 2026-12-04 | Python, Claude |
| httpx | 0.29.0 | 2026-11-26 | All three |
| Docker Engine | 29.10.2 | 2026-12-10 | Python, Claude, Agentic. Dockerfiles weren't built here |
| Claude API | `2026-10-21` | | Claude |
| anthropic (Python) | 2.21.0 | 2026-12-14 | All three |
| @anthropic-ai/sdk | 1.21.0 | 2026-12-14 | Claude |
| Claude Code | 2.1.347 | 2026-12-14 | Claude |
| claude-agent-sdk | 0.2.194 | 2026-12-15 | Claude, Agentic |
| MCP specification | 2026-07-28 | | Claude, Agentic |
| mcp (Python SDK) | 2.3.0 | 2026-10-02 | Claude, Agentic, Python |
| @modelcontextprotocol/server | 2.5.0 | 2026-12-08 | Agentic, Claude |
| MCP Inspector | 2.19.0 | 2026-12-11 | Agentic |
| LangGraph | 1.3.3 | 2026-12-12 | Agentic |
| LangChain | 1.7.0 | 2026-12-15 | Agentic |
| OpenAI Agents SDK | 0.27.0 | 2026-12-09 | Agentic |
| pandas | 3.1.2 | | Python |
| Polars | 2.2.0 | | Python |
| DuckDB | 2.0.1 | | Python |
| OpenCV (headless) | 5.1.0.95 | | Python |
| scikit-learn | 1.10.0 | | Python |
| PyTorch | 2.16.0 | | Python |
| Django | 6.1.4 | | Python |
| Django REST framework | 3.18.3 | | Python |
| Celery | 5.7.0 | | Python |
| redis-py, with fakeredis | 8.2.1 | | Python |
| PyMongo, with mongomock | 4.20.3 | | Python |
| OpenTelemetry SDK | 1.46.2 | | Python |
| boto3, with moto | 1.45.5 | | Python |
| Terraform | 1.17.3 | | Python. The configuration wasn't run here |

## Main sources

| Subject | Source |
|---|---|
| Claude models, API, prices | platform.claude.com/docs |
| Claude Code, Agent SDK | code.claude.com/docs |
| Agent Skills | agentskills.io, and Anthropic's documentation |
| Agent design | Anthropic's engineering articles, such as “Building effective agents” |
| MCP | modelcontextprotocol.io, specification 2026-07-28, and both SDK repositories |
| LangGraph, LangChain | docs.langchain.com |
| OpenAI Agents SDK | openai.github.io/openai-agents-python |
| Python, packaging | docs.python.org, docs.astral.sh, packaging.python.org |
| FastAPI, SQLAlchemy, pytest | Each project's own documentation |
| AWS, Terraform, Docker, Kubernetes | docs.aws.amazon.com, developer.hashicorp.com, docs.docker.com, kubernetes.io/docs |
| pandas, Django, Celery, PostgreSQL, Redis | Each project's own documentation |
| Salesforce REST API | developer.salesforce.com/docs/platform/api-rest |
| Security | OWASP's lists for LLM applications and agents |

## Claude certifications

Five exams, taken from the official exam guides (PDF). Domains and weights in `certifications.yaml` are copied as facts. The practice questions are our own.

| Exam | Code |
|---|---|
| Associate, Foundations | CCAO-F |
| Developer, Foundations | CCDV-F |
| Developer, Professional | CCDV-P |
| Architect, Foundations | CCAR-F |
| Architect, Professional | CCAR-P |

- **Access is restricted.** On the day of checking, only people at organisations in the Claude Partner Network could register, with a company email address. The site says so at the top of the page.
- The guides' addresses contain version numbers, so they'll change with the next edition. `npm run check:links` will notice.
- Price, length and pass mark can change. The site sends readers to the official page before they book.

## Certifications in the Python roadmap

Seven exams in detail: PCEP-30-03, PCAP-31-04, AWS CLF-C02, DVA-C03 and SAA-C03, KCNA and CKAD. Domains and weights come from each official guide. Others are only listed, with a link.

- Prices of the Python Institute's exams couldn't be confirmed, and the page says so.
- AWS replaces exam versions every few years. Check the code before you update the page.

## Where sources disagreed, or were unclear

- **MCP before and after July 2026.** The 2026-07-28 specification removed the opening handshake, and changed how servers ask for confirmation. Most tutorials show the older way. The chapters teach the current one, and say what older material will look like.
- **MCP SDK version 2.** Several popular videos use version 1. They're marked.
- **Sampling settings.** Older Claude tutorials set `temperature`. Requests with API version 2026-10-21 refuse it. The chapters don't use it.
- **“15 times more tokens” for multi-agent systems.** This is one published measurement by Anthropic, about its own research system. The chapter quotes it as that, and not as a general rule.
- **Model names and prices** change most often. They're in few places, each with its date.

## Keeping it current

| When | What |
|---|---|
| Monthly | `npm run check:links`, then look at anything listed |
| Every three months | Compare the versions above, update `tools/lab-requirements.txt`, run `npm run check:code` |
| When a model, an MCP specification or an exam guide is released | Reread the chapters that name it, and change `checked` only after reading |
