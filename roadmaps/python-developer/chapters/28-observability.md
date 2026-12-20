---
title: Observability and running things in production
article: Knowing that it's broken before your users tell you
description: Structured logs, metrics with Prometheus and Grafana, tracing with OpenTelemetry, useful alerts, service goals, incidents and load tests.
phase: 5
level: advanced
minutes: 360
requires: [servers-networking, docker-in-depth]
why: Your app is live, and you can't attach a debugger to it. What it tells you about itself is all you have at three in the morning, so you have to build that in beforehand.
objectives:
  - "Write logs that a machine can search and a person can follow"
  - "Measure the four numbers that show whether a service is healthy"
  - "Follow one request through several services"
  - "Set alerts that are worth waking up for"
outcome: When someone says “it was slow this morning”, you can show what was slow, for whom, and why.
topics: [Logging, structlog, Request ids, Metrics, Prometheus, Grafana, Percentiles, Tracing, OpenTelemetry, SLO, Error budget, Alerts, Incidents, Postmortems, Load testing, Sentry]
related:
  - { to: "chapter:concurrency-performance", why: "Once you know where it's slow, this helps you fix it." }
  - { to: "chapter:claude-developer/evaluation-security", why: "The same thinking, for apps that use a language model." }
versions: structlog 26, prometheus-client 0.27 and OpenTelemetry 1.46
checked: 2026-12-20
exercise:
  title: A dashboard, an alarm and a staged outage
  goal: "Make your API observable, cause an outage on purpose, and find the cause using only what the system tells you."
  steps:
    - "Write logs as JSON, with a request id in every line."
    - "Offer a `/metrics` route. Add Prometheus and Grafana to your Compose file."
    - "Build one dashboard with four graphs: requests, errors, duration at the 95th percentile, and database connections in use."
    - "Set an alarm for a high error rate over five minutes."
    - "Ask someone else to build in a fault, such as a slow query or a wrong password after ten minutes. Find it without looking at the code."
    - "Write a one-page review of the incident."
  expected: "You can name the moment, the affected route and the cause, each with a graph or a log line as evidence."
  hints:
    - "`histogram_quantile(0.95, sum(rate(http_seconds_bucket[5m])) by (le, route))` gives the 95th percentile for each route."
    - "Create load with Locust, or the graphs will be empty."
  checklist:
    - "You can find all the log lines for one request with one search"
    - "No passwords, tokens or personal data are in the logs"
    - "Metric labels use the pattern of the route and not the full address"
    - "The alarm fired during the outage, and stopped afterwards"
  challenge: "Add traces with OpenTelemetry, and look at one slow request in Jaeger or Tempo."
---

There are three kinds of signals, and each answers a different question:

| | Question | Cost |
|---|---|---|
| **Metrics** | Is something wrong? How much? | Low, always on |
| **Traces** | Where in the system does it happen? | Medium, often only a sample |
| **Logs** | What exactly happened? | High with a lot of traffic |

Usually you go through them in this order: a graph shows the rise, a trace shows the slow step, a log line gives the reason.

## Logs

Sentences are nice to read and hard to search. Write **events with fields**:

```python title="logs.py" run
import logging

import structlog

structlog.configure(
    processors=[
        structlog.contextvars.merge_contextvars,
        structlog.processors.add_log_level,
        structlog.processors.format_exc_info,
        structlog.processors.JSONRenderer(sort_keys=True),
    ],
    wrapper_class=structlog.make_filtering_bound_logger(logging.INFO),
)
log = structlog.get_logger()


def charge(order_id: int, cents: int) -> None:
    log.debug("not shown at this level")
    log.info("payment_started", order_id=order_id, cents=cents)
    log.warning("payment_retry", order_id=order_id, attempt=2, reason="timeout")


structlog.contextvars.bind_contextvars(request_id="r-81f2", user_id=7)      # once per request, in a middleware
charge(42, 1999)
```
```text
{"cents": 1999, "event": "payment_started", "level": "info", "order_id": 42, "request_id": "r-81f2", "user_id": 7}
{"attempt": 2, "event": "payment_retry", "level": "warning", "order_id": 42, "reason": "timeout", "request_id": "r-81f2", "user_id": 7}
```

`charge` knows nothing about the request id, and still it's in every line. The context follows the request, also in async code. Give the id back to the client in a header such as `X-Request-ID`, and show it on the error page. Then a user can send you one word, and you'll find everything.

- **Levels:** `ERROR` means that someone has to do something. `WARNING` means that it's unusual but handled. `INFO` is for important events, `DEBUG` for development.
- Write to **standard output**. Docker, systemd or the platform collects it. The app shouldn't have to look after log files.
- **Leave out** passwords, tokens, card numbers and as much personal data as you can. Logs are copied to many places and are read by many people.

For errors, use a tool such as **Sentry**. It groups equal exceptions, shows the variables, and tells you since which version it has been happening.

## Metrics

A metric is a number over time. Four of them describe nearly every service. Google calls them the **golden signals**: traffic, errors, duration, and how full it is.

```python title="metrics.py" run
from prometheus_client import CollectorRegistry, Counter, Histogram, generate_latest

registry = CollectorRegistry()
REQUESTS = Counter("http_requests", "Requests", ["route", "status"], registry=registry)
SECONDS = Histogram("http_seconds", "Duration", ["route"], buckets=(0.1, 0.5, 1, 5), registry=registry)

for duration, status in [(0.05, 200), (0.07, 200), (0.3, 200), (0.08, 200), (4.2, 500)]:
    REQUESTS.labels("/tasks/{id}", status).inc()
    SECONDS.labels("/tasks/{id}").observe(duration)

for line in generate_latest(registry).decode().splitlines():
    if "_total{" in line or "_bucket" in line:
        print(line)
```
```text
http_requests_total{route="/tasks/{id}",status="200"} 4.0
http_requests_total{route="/tasks/{id}",status="500"} 1.0
http_seconds_bucket{le="0.1",route="/tasks/{id}"} 3.0
http_seconds_bucket{le="0.5",route="/tasks/{id}"} 4.0
http_seconds_bucket{le="1.0",route="/tasks/{id}"} 4.0
http_seconds_bucket{le="5.0",route="/tasks/{id}"} 5.0
http_seconds_bucket{le="+Inf",route="/tasks/{id}"} 5.0
```

Your app offers these numbers at `/metrics`, and **Prometheus** fetches them every few seconds. A counter only goes up, and Prometheus works out the rate. In a histogram, each bucket contains everything up to its limit.

> [!WARNING]
> Each combination of labels is stored separately. `route="/tasks/{id}"` is one series. `route="/tasks/81724"` is a new one for each task, and a user id in a label brings Prometheus to its knees. Details like these belong in logs and traces.

### Averages lie

```python title="percentiles.py" run
from statistics import mean, quantiles

durations = [0.1] * 95 + [6.0] * 5               # 5 of 100 people wait six seconds
cuts = quantiles(durations, n=100)
print(f"average {mean(durations):.2f}s, median {cuts[49]:.2f}s, 99th percentile {cuts[98]:.2f}s")
```
```text
average 0.40s, median 0.10s, 99th percentile 6.00s
```

An average below half a second looks healthy, while one person in twenty gives up. So use **percentiles**: "95% of requests take less than 300 ms". And someone who loads 20 things per page meets your slowest 5% on most pages.

## Traces

When a request goes through several services, a **trace** shows the whole way. It consists of **spans**, each with a start, an end and a parent.

```python title="tracing.py" run
from opentelemetry import trace
from opentelemetry.sdk.trace import TracerProvider
from opentelemetry.sdk.trace.export import SimpleSpanProcessor
from opentelemetry.sdk.trace.export.in_memory_span_exporter import InMemorySpanExporter

spans = InMemorySpanExporter()                    # in production: an OTLP exporter
provider = TracerProvider()
provider.add_span_processor(SimpleSpanProcessor(spans))
tracer = trace.get_tracer("shop", tracer_provider=provider)

with tracer.start_as_current_span("POST /orders") as request:
    request.set_attribute("user.id", 7)
    with tracer.start_as_current_span("check stock"):
        pass
    with tracer.start_as_current_span("charge card") as card:
        card.add_event("retry", {"attempt": 2})

names = {s.context.span_id: s.name for s in spans.get_finished_spans()}
for s in spans.get_finished_spans():
    print(s.name, "<-", names.get(s.parent.span_id) if s.parent else "start")
print(len({s.context.trace_id for s in spans.get_finished_spans()}), "trace")
```
```text
check stock <- POST /orders
charge card <- POST /orders
POST /orders <- start
1 trace
```

**OpenTelemetry** is the standard, supported by every large provider. You rarely create spans by hand. Start the app with `opentelemetry-instrument uvicorn …`, and FastAPI, SQLAlchemy, HTTPX and Redis report by themselves. Between services, the id travels in the `traceparent` header. Then Jaeger, Tempo or a paid service shows you a waterfall diagram, and the long bar is your problem.

## How good is good enough?

100% isn't the goal. It's impossible, and even getting close is expensive. Agree on a **service level objective** (SLO) instead, for example "99.9% of requests succeed, measured over 30 days".

| Goal | Allowed failure in 30 days |
|---|---|
| 99% | 7 hours 12 minutes |
| 99.9% | 43 minutes |
| 99.99% | 4 minutes |

What's allowed is the **error budget**. If there's plenty left, release often and try things. If it's used up, stability comes first. That ends the eternal argument between "more features" and "don't touch anything" with a number.

## Alerts

An alarm must satisfy three conditions: people are affected, somebody has to act now, and it's clear what to do. All the others are graphs.

- Alert on **symptoms**, not on causes. "5% of orders fail" wakes someone. "Processor at 90%" doesn't, because that may be perfectly fine.
- Require that it lasts for a few minutes.
- Link a short **runbook**: what it means, what to check first, how to go back to the last version.
- Check from outside as well, with a service that calls your site every minute. If the whole server is gone, it can't send you a message.
- Watch what should happen but doesn't. A nightly job should report its success to a service such as Healthchecks.io, which raises the alarm when the report is missing.

## When it happens

1. **Reduce the damage first.** Go back to the last version, switch off the feature. Look for the cause later.
2. One person leads, and one writes down what happens and when.
3. Tell the people affected early, and honestly. "We're working on it, next update in 30 minutes" is enough.
4. Afterwards, write a **postmortem** without blame: what happened, why was it possible, what do we change? "Ravi made a mistake" isn't a cause. "One command could delete the live database without asking" is.

## Will it hold?

Find your limit before your users do. **Locust** lets you describe visitors in Python:

```python title="locustfile.py"
from locust import HttpUser, between, task


class Visitor(HttpUser):
    wait_time = between(1, 5)

    @task(10)
    def list_tasks(self) -> None:
        self.client.get("/tasks")

    @task(1)
    def create(self) -> None:
        self.client.post("/tasks", json={"title": "Load test"})
```

Increase the number slowly and watch your dashboard. The first thing to run out is usually database connections, not the processor. Run this only against your own systems, and never against production without telling anyone.

## Common mistakes

- **Alarms that everybody ignores.** Delete them. One real alarm is worth more than fifty loud ones.
- **Logging every request body.** It costs money, and it breaks data-protection law.
- **Only technical graphs.** "Orders per minute" shows problems that no processor graph shows.
- **Building a complete platform for one small app.** Start with a health check from outside, error tracking and structured logs. That's an afternoon.

## Summary

- Metrics say that something is wrong, traces where, logs why.
- Put a request id into every log line.
- Look at percentiles, and choose labels with few values.
- Alert on what hurts users, with instructions. Limit the damage first, then look for the cause.

## References

- [Site Reliability Engineering](https://sre.google/books/), Google's books, free online
- [Prometheus: instrumentation](https://prometheus.io/docs/practices/instrumentation/) and [histograms](https://prometheus.io/docs/practices/histograms/)
- [OpenTelemetry for Python](https://opentelemetry.io/docs/languages/python/)
- [structlog](https://www.structlog.org/en/stable/) and [Locust](https://docs.locust.io/en/stable/)
