---
title: Cloud computing with AWS
article: The dozen services that matter, and how not to get a surprise bill
description: Accounts, IAM, regions, VPC networking, EC2, S3, RDS, load balancers and containers on ECS, with costs and security from the first hour.
phase: 6
level: intermediate
minutes: 720
requires: [servers-networking, docker-in-depth, ci-cd]
why: AWS has more than 200 services, and you need about twelve. You already know what they do, since you've set up a server, a firewall, a database and a proxy by hand. Now you rent them.
objectives:
  - "Secure a new account and put a limit on its cost"
  - "Write IAM policies that allow only what's needed"
  - "Design a small network with public and private parts"
  - "Run a container with a managed database, and explain each piece"
outcome: Your API runs on AWS in a setup that you can draw from memory, price and take down again.
topics: [Regions, Availability Zones, IAM, Policies, Roles, VPC, Security groups, EC2, EBS, S3, RDS, ELB, ECS, Fargate, CloudWatch, Route 53, Budgets, Shared responsibility, Well-Architected]
related:
  - { to: "chapter:terraform-clouds", why: "Create all of this from code and not by clicking." }
  - { to: "chapter:servers-networking", why: "The same parts on one machine." }
versions: AWS CLI 2
checked: 2026-12-20
exercise:
  title: Put it online, then take it down
  goal: "Run your container on AWS with a managed database behind a load balancer, write down what it costs, and remove every trace."
  steps:
    - "Create the account. Turn on multi-factor sign-in for the root user, then don't use that user again. Set a budget of 10 dollars with an email alert."
    - "Draw the network before you create anything: two public and two private subnets in two zones."
    - "Put a PostgreSQL database into the private subnets. Let only the app's security group reach it."
    - "Push the image to ECR, and run it on ECS with Fargate behind a load balancer."
    - "Keep the database password in Secrets Manager. Store uploads in a private S3 bucket."
    - "Work out the monthly cost with the pricing calculator, then delete everything. Check the bill two days later."
  expected: "The API answers through the load balancer and can't be reached any other way. Two days later, no new costs are added."
  hints:
    - "Load balancers, NAT gateways and databases cost money every hour, even without visitors."
    - "If a task can't start, look at the “stopped reason” in ECS first. It's often a missing permission to fetch the image or the secret."
  checklist:
    - "The database has no public address"
    - "The app uses a role, and there's no access key anywhere"
    - "You can explain why each security-group rule exists"
    - "The region is empty again"
  challenge: "Do the same with App Runner's or ECS's simplest mode, and compare the effort and the price."
---

Cloud computing means renting someone else's computers by the second, through an API. The three usual levels:

- **IaaS**, infrastructure: you get a virtual machine, and everything on it is your job. EC2.
- **PaaS**, platform: you bring the code or the image. Elastic Beanstalk, App Runner, partly ECS.
- **SaaS**, software: you use the finished product. Gmail.

The advantage isn't a low price. A small rented server is cheaper. The advantage is that you can have a second database in ten minutes, one in Tokyo as well, and stop paying for both tomorrow.

## The first hour with a new account

> [!WARNING]
> Do this before anything else. Bills of thousands of dollars from stolen keys are a common story.

1. Turn on **MFA** for the root user, then put its password away. Use it only for billing emergencies.
2. Create yourself a normal sign-in through **IAM Identity Center**.
3. Create a **budget** with alerts at 50% and 100%.
4. Choose one region near your users, and stay in it.

At the time of checking, new customers get 100 dollars in credits, and up to 100 more for trying certain services. On the free plan, the account closes by itself after six months or when the credits run out. Some services also stay free for ever within limits. Read [the current terms](https://aws.amazon.com/free/), because older tutorials describe a different system.

On your own machine, sign in with `aws sso login`. It gives you short-lived access. Avoid creating access keys at all. You can't lose what doesn't exist.

## Regions and zones

A **region** is a place, such as `eu-central-1` in Frankfurt. It contains several **Availability Zones**, which are separate data centres with their own power. If one burns down, the others continue. So anything important runs in at least two zones.

Choose the region by law (where may the data be?), distance, price, and whether the service exists there.

## IAM: who may do what

IAM is the most important service, and the source of most errors. A **policy** lists what's allowed:

```json title="policy.json"
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": ["s3:GetObject", "s3:PutObject"],
      "Resource": "arn:aws:s3:::tally-receipts/uploads/*"
    }
  ]
}
```

Read it as a sentence: allow reading and writing objects below `uploads/` in this bucket. Everything that isn't allowed is forbidden, and an explicit `Deny` always wins.

- A **user** is a person with a long-lived key. Avoid them.
- A **role** is a set of rights that someone or something takes on for a while. Your container has a role, GitHub Actions has one, you have one. The credentials are temporary and renewed automatically. `boto3` finds them by itself.

`"Action": "*", "Resource": "*"` makes every error go away, and every protection too. Start with nothing, and add what the error message names.

## The network

```flow TB "Only the load balancer can be reached from outside"
net[Internet] -> lb*[Load balancer|public subnets]
lb -> app[Containers|private subnets]
app -> db+[PostgreSQL, RDS|private subnets]
app -> s3[S3|through a VPC endpoint]
app --> nat~[NAT gateway|for calls to the outside]
```

A **VPC** is your own private network. **Subnets** divide it, each in one zone. A subnet is public if it has a route to the internet gateway, and private if it hasn't.

A **security group** is a firewall around a resource. Its best feature is that you can name another group as the source. "Port 5432, only from the app's group" stays right, however many containers there are. If a connection times out, look here first.

A NAT gateway lets private machines call out. It costs around 30 dollars a month plus traffic, and that surprises many people. For S3, use a free VPC endpoint instead.

## Computing power

| Service | You bring | Choose it when |
|---|---|---|
| **EC2** | Everything from the operating system up | You need full control or special hardware |
| **ECS with Fargate** | An image | The usual choice for a web app or a worker |
| **Lambda** | A function | Occasional or very uneven work, reactions to events |
| **EKS** | Kubernetes manifests | You already use Kubernetes, and have people who know it |

On EC2, the name says what you get. `t4g.small` is family T (short bursts), generation 4, ARM processor, size small. **On demand** costs the most. **Savings Plans** are cheaper if you commit for a year. **Spot** is much cheaper, and the machine can be taken away with two minutes' notice, which is fine for jobs that can be repeated.

In ECS, a **task definition** describes the container, like a service in Compose. A **service** keeps the wanted number of copies running and registers them with the load balancer. **Auto scaling** changes that number, for example by processor load.

## Storage

**S3** stores files of any size, called objects, in buckets. It's cheap, practically never loses anything, and it's the glue between services. Know these four settings: **Block Public Access** stays on. **Versioning** protects against accidental deletion. **Lifecycle rules** move old files to cheaper storage or delete them. **Encryption** is on by default.

Never send large files through your app. Give the browser a **presigned URL** that lets it upload straight to S3 for a few minutes. [The next chapter](chapter:aws-python) has the code.

**EBS** is a disk for one EC2 machine. **EFS** is a shared network drive.

## Databases

**RDS** runs PostgreSQL or MySQL for you: installation, backups, updates. **Multi-AZ** keeps a second copy in another zone and switches over when the first fails. That's for availability, and you can't read from it in the simplest form. **Read replicas** are for load. **Aurora** is Amazon's own version, faster and more expensive. **DynamoDB** you know from [the NoSQL chapter](chapter:nosql-redis), and **ElastiCache** is Redis or Valkey.

## Around it

- **Route 53**: DNS. **CloudFront**: a CDN, which keeps copies close to your users. **ACM**: free certificates for both.
- **CloudWatch**: logs, metrics and alarms. Set how long logs are kept, because the default is for ever.
- **Secrets Manager** and **Parameter Store**: secrets and settings.
- **CloudTrail**: who did what in the account. You'll need it on the day something goes wrong.

## Who's responsible?

In the **shared responsibility model**, AWS looks after the building, the hardware and the managed services. You look after your data, the permissions, the configuration and your code. A public S3 bucket with customer data is your fault, not Amazon's. Nearly every "AWS data leak" in the news was one of these.

The **Well-Architected Framework** collects good questions in six areas: operations, security, reliability, performance, cost and sustainability. It's the basis of the architect exam, and a good checklist for your own project.

## Costs

The bill usually comes from four places: machines that run while nobody uses them, the NAT gateway, data going out to the internet, and logs that nobody deletes.

- Give every resource a tag such as `project=tally`. Otherwise nobody knows what the bill is for.
- Delete what you were only trying out, on the same day.
- Look at **Cost Explorer** once a week.

## Common mistakes

- **Clicking everything together.** It's good for learning, and can't be repeated. [Terraform](chapter:terraform-clouds) comes soon.
- **Access keys in the code or in `.env`.** Use roles.
- **The database in a public subnet**, "only for a moment".
- **Lambda, Kubernetes and Kafka in the first version.** ECS, RDS and S3 carry most companies a long way.

## Summary

- MFA, a budget and no root user come first.
- Roles and narrow policies. Everything not allowed is forbidden.
- Only the load balancer is public. Security groups refer to each other.
- ECS on Fargate, RDS and S3 are a solid standard setup.

## References

- [AWS documentation](https://docs.aws.amazon.com/) and [Skill Builder](https://skillbuilder.aws/), with many free courses
- [IAM: security best practices](https://docs.aws.amazon.com/IAM/latest/UserGuide/best-practices.html)
- [Well-Architected Framework](https://docs.aws.amazon.com/wellarchitected/latest/framework/welcome.html)
- [AWS Pricing Calculator](https://calculator.aws/)
