---
title: AWS from Python and serverless
article: Files, queues and functions without a server to look after
description: boto3 in practice, with S3 uploads, SQS workers, Lambda functions, API Gateway, DynamoDB, EventBridge and testing without an AWS account.
phase: 6
level: advanced
minutes: 480
requires: [aws-core, integrations-messaging, nosql-redis]
why: So far AWS ran your program. Now your program uses AWS. With a bucket, a queue and a function you can build things that cost nothing while nobody uses them, and cope with thousands of requests when they come.
objectives:
  - "Work with S3 from Python, including uploads straight from the browser"
  - "Write a Lambda function that survives repeated and partly failed events"
  - "Test AWS code on your own machine"
  - "Say when serverless is a good idea, and when it isn't"
outcome: You can build an event-driven feature, from upload to result, and explain its cost per thousand uses.
topics: [boto3, S3, Presigned URLs, SQS, SNS, EventBridge, Lambda, Cold starts, API Gateway, DynamoDB, Step Functions, Bedrock, moto, SAM]
related:
  - { to: "chapter:integrations-messaging", why: "Idempotency, retries and dead letters, which all come back here." }
  - { to: "chapter:documents-images", why: "What the function in the exercise does with each file." }
versions: boto3 1.45 and Lambda's Python 3.15 runtime
checked: 2026-12-20
exercise:
  title: Upload a receipt, get a row
  goal: "Build a small pipeline: the browser uploads a file to S3, a function reads it, and the result lands in DynamoDB."
  steps:
    - "Write a route that returns a presigned upload for one file of at most 5 MB."
    - "Let S3 send a message to SQS for each new file, and let SQS start a Lambda function."
    - "In the function, read the file, take out the data and save it. The key is the file's version, so that a repeat does no harm."
    - "Report failed messages one by one. After three failures, they go into a dead-letter queue."
    - "Write tests with `moto`, then deploy with AWS SAM or Terraform."
    - "Upload 50 files, one of them broken. Then look at the logs, the queue and the costs."
  expected: "49 rows, one message in the dead-letter queue, and an alarm that tells you about it."
  hints:
    - "The object's key arrives URL-encoded. Use `urllib.parse.unquote_plus`."
    - "The function must not write into the bucket and prefix that starts it, or it will call itself for ever."
  checklist:
    - "The function's role can read one prefix and write one table"
    - "The same event twice gives one row"
    - "There's an alarm on the dead-letter queue"
  challenge: "Add a Step Functions workflow in which a person approves amounts over 500 euros."
---

## boto3

`boto3` is the official library. It has two interfaces. The **client** mirrors the API one to one, and it's the one to use. The older **resource** interface isn't being developed further.

```python title="storage.py" run
import boto3
from botocore.config import Config
from botocore.exceptions import ClientError
from moto import mock_aws

settings = Config(region_name="eu-central-1", connect_timeout=3, read_timeout=10, retries={"mode": "standard", "max_attempts": 4})


@mock_aws                                          # pretends to be AWS, in memory
def main() -> None:
    s3 = boto3.client("s3", config=settings, aws_access_key_id="test", aws_secret_access_key="test")
    s3.create_bucket(Bucket="tally", CreateBucketConfiguration={"LocationConstraint": "eu-central-1"})

    for n in range(1500):
        s3.put_object(Bucket="tally", Key=f"receipts/{n:04}.txt", Body=b"total 12.50")

    first_answer = s3.list_objects_v2(Bucket="tally", Prefix="receipts/")
    pages = s3.get_paginator("list_objects_v2").paginate(Bucket="tally", Prefix="receipts/")
    print(len(first_answer["Contents"]), "in one answer,", sum(len(p["Contents"]) for p in pages), "in all pages")

    try:
        s3.get_object(Bucket="tally", Key="receipts/nope.txt")
    except ClientError as error:
        print(error.response["Error"]["Code"])


main()
```
```text
1000 in one answer, 1500 in all pages
NoSuchKey
```

Two lessons that otherwise cost you a bad day. Every list comes **in pages** of at most 1,000, and without a paginator you quietly miss the rest. And all errors are a `ClientError`, with the interesting part in `error.response["Error"]["Code"]`.

Create the client once per process. It's slow to make and safe to share between threads. Never write keys into the code. `boto3` finds the role of the container, the function or your own `aws sso login`.

## Uploads without a detour

```python title="uploads.py" run
from uuid import UUID

import boto3

s3 = boto3.client("s3", region_name="eu-central-1", aws_access_key_id="test", aws_secret_access_key="test")


def upload_form(user_id: int, upload_id: UUID) -> dict:
    return s3.generate_presigned_post(
        Bucket="tally",
        Key=f"receipts/{user_id}/{upload_id}",                  # you choose the name, never the client
        Conditions=[["content-length-range", 1, 5_000_000], ["starts-with", "$Content-Type", "image/"]],
        ExpiresIn=300,
    )


form = upload_form(7, UUID(int=1))
print(form["fields"]["key"], "policy" in form["fields"])
```
```text
receipts/7/00000000-0000-0000-0000-000000000001 True
```

The browser sends the file straight to S3. Your server never touches it, so a 100 MB video doesn't keep a worker busy. The signature allows exactly one name, one size range and five minutes. The calculation happens locally, without a request to AWS. For downloads, there's `generate_presigned_url`.

## Lambda: a function that AWS calls

You upload a function. AWS runs it when something happens, and you pay for the time it runs. Without events, it costs nothing.

```flow LR "Nobody waits, and nothing is lost"
b[Browser] -> s3[S3]: upload
s3 -> q[SQS|the queue]: new file
q -> l*[Lambda|up to 10 at a time]
l -> d+[DynamoDB|one row each]
q --> x~[Dead-letter queue|after 3 tries]
```

```python title="handler.py"
import json
from urllib.parse import unquote_plus

import boto3
from botocore.exceptions import ClientError

s3 = boto3.client("s3", region_name="eu-central-1")             # outside the handler: reused by the next call
table = boto3.client("dynamodb", region_name="eu-central-1")


def process(bucket: str, key: str) -> None:
    text = s3.get_object(Bucket=bucket, Key=key)["Body"].read().decode()
    cents = round(float(text.removeprefix("total ")) * 100)
    try:
        table.put_item(TableName="receipts", Item={"pk": {"S": key}, "cents": {"N": str(cents)}}, ConditionExpression="attribute_not_exists(pk)")
    except ClientError as error:
        if error.response["Error"]["Code"] != "ConditionalCheckFailedException":
            raise
        print(json.dumps({"event": "already_done", "key": key}))


def handler(event: dict, context: object) -> dict:
    failed = []
    for message in event["Records"]:
        try:
            for record in json.loads(message["body"])["Records"]:
                process(record["s3"]["bucket"]["name"], unquote_plus(record["s3"]["object"]["key"]))
        except Exception as error:                               # one bad message must not stop the others
            print(json.dumps({"event": "failed", "message": message["messageId"], "error": repr(error)}))
            failed.append({"itemIdentifier": message["messageId"]})
    return {"batchItemFailures": failed}
```

And here's the test, which needs neither an account nor a network:

```python title="test_handler.py" test
import json

import boto3
import pytest
from moto import mock_aws


def message(n: str, key: str) -> dict:
    return {"messageId": n, "body": json.dumps({"Records": [{"s3": {"bucket": {"name": "tally"}, "object": {"key": key}}}]})}


@pytest.fixture
def aws(monkeypatch):
    for name in ("AWS_ACCESS_KEY_ID", "AWS_SECRET_ACCESS_KEY"):
        monkeypatch.setenv(name, "test")
    with mock_aws():
        s3 = boto3.client("s3", region_name="eu-central-1")
        s3.create_bucket(Bucket="tally", CreateBucketConfiguration={"LocationConstraint": "eu-central-1"})
        s3.put_object(Bucket="tally", Key="my receipt.txt", Body=b"total 12.50")
        s3.put_object(Bucket="tally", Key="bad.txt", Body=b"???")
        db = boto3.client("dynamodb", region_name="eu-central-1")
        db.create_table(TableName="receipts", BillingMode="PAY_PER_REQUEST", KeySchema=[{"AttributeName": "pk", "KeyType": "HASH"}], AttributeDefinitions=[{"AttributeName": "pk", "AttributeType": "S"}])
        yield db


def test_bad_and_repeated_messages(aws):
    from handler import handler

    event = {"Records": [message("a", "my+receipt.txt"), message("b", "bad.txt"), message("c", "my+receipt.txt")]}
    assert handler(event, None) == {"batchItemFailures": [{"itemIdentifier": "b"}]}
    assert aws.scan(TableName="receipts")["Items"] == [{"pk": {"S": "my receipt.txt"}, "cents": {"N": "1250"}}]
```

What to remember from it:

- **Work that's delivered at least once.** The condition `attribute_not_exists` makes a repeat harmless.
- **Partial failures.** Without `batchItemFailures`, one broken file makes SQS deliver all ten messages again. You have to switch this on in the trigger with `ReportBatchItemFailures`.
- **The visibility timeout** of the queue has to be longer than the function may run, or a second copy starts on the same message. AWS recommends six times as long.

### Limits and cold starts

A function may run for at most 15 minutes. The first call after a pause takes longer, because AWS has to start a new environment. That's a **cold start**, and with large packages it can last seconds. Keep the package small, and create clients outside the handler. More memory also means more processor, so a larger setting is sometimes faster **and** cheaper.

Each call that arrives at the same time gets its own environment. A thousand of them each open a connection to PostgreSQL, and the database gives up. Limit the concurrency, use RDS Proxy, or choose DynamoDB.

## An API without a server

**API Gateway** or a **function URL** turns HTTP requests into events. FastAPI runs on Lambda too, through an adapter such as Mangum or the Lambda Web Adapter. That's convenient for small APIs. For steady traffic, a container on Fargate is cheaper and easier to understand.

## The glue

| Service | What it does |
|---|---|
| **SQS** | A queue: one message, one reader |
| **SNS** | Sends one message to many readers |
| **EventBridge** | Sends events to the right place by rules, and starts things on a schedule |
| **Step Functions** | Runs several steps in order, with retries, branches and waiting |
| **Bedrock** | Language models from several makers, through one API |

If you find yourself making one Lambda call another and wait for it, use Step Functions. Otherwise you pay twice for waiting, and nobody sees where a process got stuck.

## Testing and shipping

- **`moto`** imitates AWS in memory, and it's ideal for unit tests. It isn't AWS, though. Permissions in particular aren't checked unless you switch that on.
- **LocalStack** runs an imitation as a container, for whole workflows.
- A short test in a real, separate account finds the rest, mostly missing permissions.

Describe functions, queues and permissions as code, with **AWS SAM**, **CDK** (in Python) or Terraform. For structured logs, metrics and validated events, take a look at **Powertools for AWS Lambda**.

## When is serverless right?

**Yes:** reactions to files and events, work that comes in bursts, scheduled jobs, small internal APIs, a prototype without fixed costs.

**No:** constant heavy load, very short response times, work that takes more than 15 minutes, open connections, large machine-learning models.

## Common mistakes

- **A function that starts itself.** It writes to the bucket that triggers it. The bill grows quickly. Use a second bucket, and set a concurrency limit.
- **No dead-letter queue.** Failed events disappear after the last try.
- **`"Resource": "*"` in the function's role.** One bucket, one table, one action each.
- **Fifty tiny functions for one app.** They're hard to keep in your head. One function per topic is usually right.

## Summary

- One client per process, use paginators, look at the error code.
- Let files go straight to S3 with a signature.
- Functions get events more than once, and sometimes partly broken. Prepare for both.
- Serverless suits uneven work. Containers suit steady work.

## References

- [boto3 documentation](https://docs.aws.amazon.com/boto3/latest/)
- [Lambda with Python](https://docs.aws.amazon.com/lambda/latest/dg/lambda-python.html) and [SQS as a trigger](https://docs.aws.amazon.com/lambda/latest/dg/with-sqs.html)
- [Powertools for AWS Lambda](https://docs.powertools.aws.dev/lambda/python/latest/)
- [moto](https://docs.getmoto.org/en/latest/) and [AWS SAM](https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/what-is-sam.html)
