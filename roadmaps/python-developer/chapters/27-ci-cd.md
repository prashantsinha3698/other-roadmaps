---
title: CI/CD and release automation
article: From a push to production without holding your breath
description: GitHub Actions in depth, with test matrices, services, caching, secrets without keys, image builds, safe deployments, rollbacks and releases to PyPI.
phase: 5
level: advanced
minutes: 360
requires: [git-github, testing-quality, docker-in-depth]
why: You have tests and an image. Now a machine should run the first and ship the second. Teams that deploy ten times a day aren't braver than others. They've made each deployment small and boring.
objectives:
  - "Build a pipeline that gives an answer within five minutes"
  - "Test against a real database and several Python versions"
  - "Deploy without storing a cloud key anywhere"
  - "Release gradually, and go back within a minute"
outcome: Merging a pull request puts the change into production, and you don't have to watch.
topics: [Continuous integration, Continuous delivery, GitHub Actions, Workflows, Matrix, Caching, Secrets, OIDC, Environments, Rolling deployment, Blue-green, Canary, Feature flags, Trusted publishing, Versioning]
related:
  - { to: "chapter:packaging-deployment", why: "The first workflow, explained from the beginning." }
  - { to: "chapter:observability", why: "How you notice that a deployment went wrong." }
versions: GitHub Actions with checkout v7 and setup-uv v10
checked: 2026-12-20
exercise:
  title: A pipeline you trust
  goal: "Automate the way from a pull request to a running version, and prove that a broken version doesn't get through."
  steps:
    - "Split the checks into jobs that run in parallel: lint, types, tests. Use PostgreSQL as a service for the tests."
    - "On `main`, build an image once, tag it with the commit, and push it to GitHub's registry."
    - "Deploy that image to a test environment, and call its `/health` route and one real route."
    - "Add an environment called `production` that needs a person's approval."
    - "Open three pull requests that should fail: a failing test, a type error, a migration that doesn't run."
    - "Deploy a version with a mistake on purpose, and measure how long it takes you to go back."
  expected: "All three pull requests are blocked. The way back takes less than five minutes and needs no new build."
  hints:
    - "`act` runs workflows on your own machine, which saves a lot of “fix ci” commits."
    - "Pass the image's digest from one job to the next with `outputs`."
  checklist:
    - "Pull requests get an answer in under five minutes"
    - "There's no long-lived cloud key in the repository's secrets"
    - "Production gets exactly the image that was tested"
    - "`main` is protected"
  challenge: "Publish a small package of your own to TestPyPI from a tag, without a token."
---

Two terms first. **Continuous integration** means that everyone merges small changes often, and each one is checked automatically. **Continuous delivery** means that every version that passes could go live at the push of a button. If even the button is gone, it's continuous **deployment**.

## A pipeline has one job: to find problems early

Put the fast checks first. A developer who waits 20 minutes for an answer starts something else, and comes back an hour later.

```flow LR "The same image goes all the way"
pr[Pull request] -> c*[Checks|lint, types, tests]
c -> m[Merge to main]
m -> i[Build one image|tag = commit]
i -> s[Staging|smoke test]
s -> p+[Production|gradually]
p --> i: roll back to an older image
```

```yaml title=".github/workflows/ci.yml"
name: CI
on:
  pull_request:
  push:
    branches: [main]

permissions:
  contents: read

concurrency:
  group: ci-${{ github.ref }}
  cancel-in-progress: ${{ github.event_name == 'pull_request' }}

jobs:
  quality:
    runs-on: ubuntu-latest
    timeout-minutes: 10
    steps:
      - uses: actions/checkout@v7
      - uses: astral-sh/setup-uv@v10
        with: { enable-cache: true }
      - run: uv sync --locked
      - run: uv run ruff check . && uv run ruff format --check .
      - run: uv run mypy src

  test:
    runs-on: ubuntu-latest
    timeout-minutes: 15
    strategy:
      fail-fast: false
      matrix:
        python: ["3.13", "3.14", "3.15"]
    services:
      postgres:
        image: postgres:18
        env: { POSTGRES_PASSWORD: test }
        ports: ["5432:5432"]
        options: --health-cmd pg_isready --health-interval 5s --health-retries 10
    env:
      DATABASE_URL: postgresql+psycopg://postgres:test@localhost:5432/postgres
    steps:
      - uses: actions/checkout@v7
      - uses: astral-sh/setup-uv@v10
        with: { enable-cache: true, python-version: "${{ matrix.python }}" }
      - run: uv sync --locked
      - run: uv run alembic upgrade head
      - run: uv run pytest --cov --maxfail=5
```

What's new here compared with the first workflow you wrote:

- **`concurrency`** cancels the old run when you push again to the same pull request.
- **`matrix`** runs the tests once per Python version. For an application, one version is enough. A library needs several.
- **`services`** starts a real PostgreSQL for the tests.
- **`timeout-minutes`** keeps a test that hangs from running for six hours.

Everything in a pipeline should also work on your own machine with the same command. If it doesn't, you'll end up debugging by pushing commits.

## Build once, deploy the same thing

```yaml title=".github/workflows/release.yml"
name: Release
on:
  push:
    branches: [main]

jobs:
  build:
    runs-on: ubuntu-latest
    permissions: { contents: read, packages: write }
    outputs:
      digest: ${{ steps.push.outputs.digest }}
    steps:
      - uses: actions/checkout@v7
      - uses: docker/setup-buildx-action@v4
      - uses: docker/login-action@v4
        with: { registry: ghcr.io, username: "${{ github.actor }}", password: "${{ secrets.GITHUB_TOKEN }}" }
      - id: push
        uses: docker/build-push-action@v7
        with:
          push: true
          tags: ghcr.io/${{ github.repository }}:${{ github.sha }}
          cache-from: type=gha
          cache-to: type=gha,mode=max

  deploy:
    needs: build
    runs-on: ubuntu-latest
    environment: production
    permissions: { contents: read, id-token: write }
    steps:
      - uses: actions/checkout@v7
      - uses: aws-actions/configure-aws-credentials@v6
        with:
          role-to-assume: arn:aws:iam::123456789012:role/deploy-tasks
          aws-region: eu-central-1
      - run: ./scripts/deploy.sh "ghcr.io/${{ github.repository }}@${{ needs.build.outputs.digest }}"
      - run: ./scripts/smoke-test.sh https://tasks.example.com
```

If you build again for production, you're shipping something that nobody has tested. A base image or a package may have changed in between. So there's **one build**, and its digest travels through every stage.

### No stored keys

Notice what's missing: an AWS key. With `id-token: write`, GitHub hands out a signed statement: "this is the main branch of this repository". AWS checks it and gives access for an hour. This is **OIDC**. Nothing that's stored can leak. Set it up once, and limit the role to your repository **and** branch.

More rules for secrets:

- Give `permissions` as narrowly as possible, per job.
- Never run code from strangers' pull requests with access to secrets. The trigger `pull_request_target` does exactly that, and it's the most common hole in public repositories.
- A foreign action is code that runs with your rights. Pin those from unknown authors to a full commit hash, and let Dependabot update them.
- Don't put `${{ github.event.pull_request.title }}` straight into a `run` line. Someone can write a command into a title. Pass it as an environment variable.

## Deploying without an outage

| Method | How it works | Good for |
|---|---|---|
| Rolling | Replace the copies one after another | The normal case |
| Blue-green | Start the new version next to the old one, then switch | A very quick way back |
| Canary | Send 5% of the traffic to the new one, and watch | Many users, risky changes |
| Feature flag | The code is live, but switched off | Separating deployment from release |

While you switch, **both versions run at the same time**. That has a consequence that many learn the hard way: the database has to suit both. So a column is never renamed in one step, but in three deployments. First, add the new column and write to both. Then move the old data and read from the new one. Finally, remove the old column. The pattern is called **expand and contract**.

**Going back** should mean starting an earlier image, and nothing else. That works only if the migration hasn't removed anything. Practise it when nothing is wrong.

## Releasing a library

If others install your code, the version number is a promise. In **semantic versioning**, `2.4.1` means: a new first number breaks something, a new second number adds something, a new third one fixes something. Write a changelog for people, not a list of commits.

```yaml title=".github/workflows/publish.yml"
name: Publish
on:
  release:
    types: [published]

jobs:
  pypi:
    runs-on: ubuntu-latest
    environment: pypi
    permissions: { id-token: write, contents: read }
    steps:
      - uses: actions/checkout@v7
      - uses: astral-sh/setup-uv@v10
      - run: uv build
      - run: uv publish
```

With **trusted publishing**, you tell PyPI once which repository and workflow may upload. There's no token that someone could steal.

## Checks worth adding

Start with lint, types and tests. Add these when they answer a question you really have:

- `pip-audit` for known holes in packages, and a scan of the image
- A check that `alembic` finds no difference between your models and the migrations
- Secret scanning with push protection, which is a setting in GitHub
- A few end-to-end tests with Playwright for the three ways through your app that earn money

A test that fails now and then for no reason is worse than none. It teaches everyone to press "run again" without looking. Repair it or delete it within a week.

## How good is it?

Four numbers from the **DORA** research are widely used: how often you deploy, how long a change takes from commit to production, how many deployments cause a problem, and how long it takes to recover. They belong together. Going faster while breaking more isn't progress.

## Common mistakes

- **A pipeline as one long script.** If it fails, nobody knows where. Use separate steps with names.
- **Deploying on Friday evening.** A good pipeline makes it possible. Your weekend still says no.
- **Everything runs on every change.** Use `paths` so that a typo in the README doesn't start 40 minutes of tests.
- **Manual steps that only one person knows.** If it isn't in the pipeline, write it down. Then put it in the pipeline.

## Summary

- Fast checks first, an answer within minutes, the same commands as on your machine.
- Build once. Move the same image through all the stages.
- Use short-lived identity and not stored keys.
- Make databases compatible with both versions, and practise the way back.

## References

- [GitHub Actions documentation](https://docs.github.com/en/actions) and [secure use](https://docs.github.com/en/actions/reference/security/secure-use)
- [OpenID Connect in Actions](https://docs.github.com/en/actions/concepts/security/openid-connect)
- [PyPI: trusted publishers](https://docs.pypi.org/trusted-publishers/)
- [DORA](https://dora.dev/), research on software delivery
