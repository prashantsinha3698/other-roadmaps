---
title: A complete cloud environment from code
description: Network, database, containers, queue, monitoring and deployment for one of your apps on AWS, described in Terraform and built with one command.
problem: "An app that runs on one person's hand-made server can't be repeated, reviewed or handed over. And nobody dares to touch it."
usecase: "The foundation for any of your projects, and a convincing piece of work for backend and DevOps jobs."
level: advanced
hours: 30 to 40 hours
requires: [docker-in-depth, ci-cd, observability, aws-core, terraform-clouds]
stack: [Terraform, AWS, ECS Fargate, RDS, S3, SQS, CloudWatch, GitHub Actions, Docker]
requirements:
  - "`terraform apply` builds everything, and `terraform destroy` removes everything"
  - "Only the load balancer can be reached from the internet"
  - "No long-lived key anywhere: roles for the app, OIDC for GitHub"
  - "A merge to `main` deploys without an outage, and the previous version can be back within five minutes"
  - "One dashboard and two alerts, each with written instructions"
  - "A budget with an alert, and a written estimate of the monthly cost"
steps:
  - { title: Estimate and protect, text: "Set the budget first. Then calculate what the environment costs per hour, and plan to destroy it at the end of each session." }
  - { title: Draw it, text: "One page: network, services, and who may talk to whom. Every arrow becomes a security-group rule." }
  - { title: Lay the foundation, text: "Remote state, then the network. Use separate states for network, data and app, so that a mistake stays small." }
  - { title: Add the data, text: "RDS in private subnets, with deletion protection and backups. Restore one backup. An untested backup is only a hope." }
  - { title: Run the app, text: "ECR, ECS on Fargate, load balancer, certificate, secrets. Migrations run as a separate task before the new version." }
  - { title: Automate it, text: "Show the plan on pull requests, and apply after approval. Deploy images by digest." }
  - { title: Watch and break it, text: "Dashboard and alerts. Then stop a task, fill the queue, and release a broken version. Check whether the alerts and the rollback work." }
result: "From an empty account to a working HTTPS address in under 30 minutes, with one command and no clicking. The README contains the drawing, the costs and the decisions."
tests:
  - "Building it a second time after `destroy` needs no manual step"
  - "A plan straight after an apply shows no changes"
  - "The database can't be reached from your laptop"
  - "Under constant load, a deployment causes no failed requests"
  - "A broken version is stopped by the health check and never receives traffic"
challenges:
  - ["The bill", "The NAT gateway, load balancer and database cost money while you sleep. Destroy the environment after each session, and keep only the state bucket."]
  - ["ECS tasks that don't start", "Read the “stopped reason”. Usually the execution role can't read the secret, or the private subnet has no way to ECR."]
  - ["`destroy` hangs", "Deletion protection or files in a bucket. That's on purpose. Remove them deliberately, in a separate step."]
extensions:
  - "The same app on EKS or on a local Kubernetes cluster, with a comparison of effort and price"
  - "A second environment from the same modules"
  - "The smallest version on Google Cloud Run, for comparison"
run: ["terraform -chdir=infra/network apply", "terraform -chdir=infra/data apply", "terraform -chdir=infra/app apply", "terraform -chdir=infra/app destroy   # and then the others, in reverse order"]
---

## How it fits together

```flow TB "The internet sees one door"
u[Users] -> lb*[Load balancer|HTTPS]
lb -> app[API|ECS Fargate, 2 zones]
app -> db+[PostgreSQL|RDS, private]
app -> q[SQS]
q -> w[Worker|ECS Fargate]
app -> s3[S3]
gh~[GitHub Actions|OIDC, no keys] -> app: new image
app --> cw[CloudWatch|dashboard, alerts]
```

Use your task API or Tally for this. The app isn't the point here, so don't build a new one.

> [!WARNING]
> This costs money, even in an account with credits. Set the budget before the first `apply`, and check the bill after the last `destroy`.

## Folder structure

```text
cloud-platform/
├── README.md             # drawing, costs, decisions
├── docs/runbook.md       # what to do when an alert fires
├── infra/
│   ├── modules/          # network, service
│   ├── network/
│   ├── data/
│   └── app/
├── .github/workflows/    # plan.yml, deploy.yml
└── load/locustfile.py
```
