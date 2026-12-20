---
title: Infrastructure as code and other clouds
article: Terraform, and finding your way around Azure and Google Cloud
description: Describe cloud infrastructure in files with Terraform, handle state, modules and drift, and translate what you know about AWS to Azure and Google Cloud.
phase: 6
level: advanced
minutes: 420
requires: [aws-core, ci-cd]
why: What you clicked together in a console can't be reviewed, repeated or rolled back. As code it can, and the same tool works for AWS, Azure, Google Cloud and GitHub.
objectives:
  - "Create, change and delete infrastructure from files"
  - "Read a plan and spot the dangerous line"
  - "Keep state safe, and work on it as a team"
  - "Find the equivalent service in another cloud"
outcome: One command builds your complete environment, and another removes it without leaving anything behind.
topics: [Infrastructure as code, Terraform, OpenTofu, Providers, Resources, Variables, State, Plan and apply, Modules, Drift, Environments, Azure, Google Cloud, Lock-in]
related:
  - { to: "chapter:aws-core", why: "Every resource here is one that you created by hand there." }
  - { to: "project:cloud-platform", why: "A complete environment built this way." }
versions: Terraform 1.12 or newer and AWS provider 6
checked: 2026-12-20
exercise:
  title: Rebuild your AWS setup from code
  goal: "Describe the setup from the AWS chapter in Terraform, build it, destroy it and build it again."
  steps:
    - "Start with one bucket. Run `init`, `plan`, `apply`, change a tag, and look at the plan again."
    - "Move the state to a remote backend with locking."
    - "Add network, database, role and container service. Split them into two or three modules."
    - "Change something by hand in the console. Run `plan` and see what Terraform says."
    - "Run `plan` on every pull request in GitHub Actions, and show the result there."
    - "Destroy everything, and build it again. Write down how long it takes."
  expected: "The second build needs no manual step. A plan straight after an apply shows no changes."
  hints:
    - "`-/+` in a plan means: delete and create again. For a database, that means the data is gone."
    - "Use `for_each` and not `count` for lists, or removing the first item moves all the others."
  checklist:
    - "No state file and no secret is in Git"
    - "The lock file `.terraform.lock.hcl` is in Git"
    - "The database is protected with `prevent_destroy`"
    - "Test and production use the same module with different values"
  challenge: "Build the smallest version of the same thing on Google Cloud or Azure, and write down the differences."
---

## The idea

You describe the **result**, not the steps. The tool compares three things: your files, its memory of what it has created (the **state**), and reality. From that it makes a plan.

```flow LR "Nothing changes before you've read the plan"
f[Your .tf files] -> p*[plan|what would change?]
s~[State|what I created] -> p
c[The cloud|what's really there] -> p
p -> y[You read it]
y -> a+[apply]
a -> s: written back
```

**Terraform** is the most widely used tool. Since 2023 its licence has had restrictions for competitors of its maker, so there's a free variant, **OpenTofu**, with nearly the same language. What you learn here applies to both. If you'd rather write Python, look at **Pulumi** or the **AWS CDK**.

## A small example

```hcl title="main.tf"
terraform {
  required_version = ">= 1.12"
  required_providers {
    aws = { source = "hashicorp/aws", version = "~> 6.0" }
  }
  backend "s3" {
    bucket       = "asha-terraform-state"
    key          = "tally/prod.tfstate"
    region       = "eu-central-1"
    encrypt      = true
    use_lockfile = true
  }
}

provider "aws" {
  region = "eu-central-1"
  default_tags { tags = { project = "tally", environment = var.environment } }
}

variable "environment" {
  type = string
  validation {
    condition     = contains(["test", "prod"], var.environment)
    error_message = "Use test or prod."
  }
}

resource "aws_s3_bucket" "receipts" {
  bucket = "tally-receipts-${var.environment}"
  lifecycle { prevent_destroy = true }
}

resource "aws_s3_bucket_public_access_block" "receipts" {
  bucket                  = aws_s3_bucket.receipts.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

data "aws_iam_policy_document" "receipts" {
  statement {
    actions   = ["s3:GetObject", "s3:PutObject"]
    resources = ["${aws_s3_bucket.receipts.arn}/uploads/*"]
  }
}

resource "aws_iam_policy" "receipts" {
  name   = "tally-receipts-${var.environment}"
  policy = data.aws_iam_policy_document.receipts.json
}

output "bucket" { value = aws_s3_bucket.receipts.bucket }
```

```bash
terraform init                                  # fetch the provider, connect to the state
terraform fmt && terraform validate
terraform plan -var environment=test -out plan.bin
terraform apply plan.bin                        # exactly the plan that you've read
terraform destroy -var environment=test
```

- A **resource** is something Terraform creates. A **data** block only reads or calculates something.
- A **variable** goes in, an **output** comes out.
- The order doesn't matter. The second block mentions the first one's `id`, so Terraform knows that the bucket comes first. It's [a graph](chapter:trees-graphs-dp) again.

## Reading a plan

| Sign | Meaning |
|---|---|
| `+` | Create |
| `~` | Change in place |
| `-` | Delete |
| `-/+` | **Delete and create again** |

The last one deserves your full attention. Some properties can't be changed later, such as the name of a bucket or the subnet group of a database. The plan then says `# forces replacement`. With a load balancer, it's a short outage. With a database, it's a disaster. Look at the summary at the end: if you wanted to change a tag and it says "1 to destroy", stop.

`prevent_destroy` makes such a plan fail. For databases, also switch on the provider's own deletion protection.

## State

The state connects your files with the real things. If it's lost, Terraform knows nothing about them any more, and wants to create everything again.

- Keep it **remote**, such as in S3 with versioning. `use_lockfile` stops two people from applying at once.
- **It contains secrets in plain text**, including database passwords. So it never goes into Git, and few people may read it. Better still, let AWS create the password and keep it in Secrets Manager (`manage_master_user_password = true`). Then Terraform never sees it.
- Split it into several states, such as network, database and apps. A mistake then affects only a part.

If something already exists, an `import` block brings it under Terraform's care. If you rename a resource in your code, add a `moved` block, or Terraform deletes the old one and creates a new one.

**Drift** is when someone changes something by hand. The next plan shows it and wants to undo it. A nightly plan in CI finds it early.

## Modules and environments

A **module** is a folder with variables and outputs, like a function. Write one when you use the same group of resources a second time, not before. There are good public ones, for example `terraform-aws-modules/vpc/aws`. Pin the version, and read what it creates.

The simplest arrangement for several environments is one folder for each:

```text
infra/
├── modules/app/
├── test/main.tf       uses ../modules/app with small values
└── prod/main.tf       uses ../modules/app with large values
```

Each has its own state, and ideally its own AWS account. An error in `test` then can't reach `prod`.

In CI, run `plan` on each pull request and `apply` after the merge, with approval. Use [OIDC](chapter:ci-cd) here as well, since this role is allowed to do a lot.

Terraform creates machines, and **Ansible** sets up what's on them. With containers, you need the second much less often than people did ten years ago.

## Other clouds

Once you know one cloud, the second takes weeks and not months. The ideas are the same.

| What | AWS | Azure | Google Cloud |
|---|---|---|---|
| Virtual machine | EC2 | Virtual Machines | Compute Engine |
| Container without servers | ECS Fargate, App Runner | Container Apps | Cloud Run |
| Kubernetes | EKS | AKS | GKE |
| Function | Lambda | Functions | Cloud Run functions |
| Files | S3 | Blob Storage | Cloud Storage |
| PostgreSQL | RDS, Aurora | Database for PostgreSQL | Cloud SQL, AlloyDB |
| Document or key-value store | DynamoDB | Cosmos DB | Firestore, Bigtable |
| Queue and events | SQS, SNS | Service Bus, Event Grid | Pub/Sub |
| Warehouse | Redshift | Fabric | BigQuery |
| Identity | IAM | Entra ID and RBAC | IAM |
| Logs and metrics | CloudWatch | Monitor | Cloud Logging, Cloud Monitoring |

The important differences:

- **Azure** is common in large companies that already use Microsoft. Everything belongs to a **resource group**, so cleaning up means deleting the group. **Managed identities** are its version of roles.
- **Google Cloud** is strong in data and Kubernetes. Everything belongs to a **project**. Networks are global and not per region. **Cloud Run** is probably the easiest way to run a container that exists: one command, and it costs nothing when nobody calls.

```bash
gcloud run deploy tasks --source . --region europe-west3
az containerapp up --name tasks --source . --location germanywestcentral
```

### Which one should you learn?

Look at the job ads in your area. Where nothing points elsewhere, choose AWS, because it has the largest share. Learn one properly. "A bit of all three" convinces nobody.

### Several clouds at once?

It sounds like insurance, and it usually doubles the work, because you can only use what they all have in common. It's more sensible to keep your app portable: containers, PostgreSQL, an interface around the file storage. Then you could move, without paying for it every day.

## Common mistakes

- **`apply -auto-approve` on your own laptop.** Read the plan. Always.
- **Making changes by hand "just this once".** Afterwards, the code is a description of the past.
- **One state for the whole company.** Every plan takes ten minutes, and each mistake can affect everything.
- **A module for each single resource.** It only adds another layer to read through.

## Summary

- Describe the result in files, read the plan, then apply it.
- `-/+` and `destroy` are the lines to look for.
- State is remote, locked, private and never in Git.
- Know one cloud well. The others are a translation table.

## References

- [Terraform: get started with AWS](https://developer.hashicorp.com/terraform/tutorials/aws-get-started) and [the style guide](https://developer.hashicorp.com/terraform/language/style)
- [The S3 backend](https://developer.hashicorp.com/terraform/language/backend/s3), including locking
- [OpenTofu](https://opentofu.org/docs/)
- [Google Cloud's comparison with AWS and Azure](https://docs.cloud.google.com/docs/get-started/aws-azure-gcp-service-comparison)
- [Azure for AWS professionals](https://learn.microsoft.com/en-us/azure/architecture/aws-professional/)
