---
title: Web security and sign-in
article: Protecting your users from attackers, and from your own mistakes
description: Password hashing, sessions, JWTs, OAuth and OpenID Connect, permissions, and the common attacks on web apps with the code that stops them.
phase: 3
level: advanced
minutes: 420
requires: [fastapi, databases-async]
why: Your API now holds other people's data. Most break-ins use a handful of well-known mistakes, and each one is easy to avoid once you've seen it.
objectives:
  - "Store passwords so that a stolen database doesn't reveal them"
  - "Choose between sessions, JWTs and API keys"
  - "Explain how “Sign in with Google” works, step by step"
  - "Prevent the most common attacks, and check for them in a test"
outcome: You can review your own API with a checklist, find at least one hole, and close it with a test.
topics: [Authentication, Authorisation, Password hashing, Sessions, Cookies, JWT, OAuth 2.0, OpenID Connect, PKCE, CORS, CSRF, XSS, SSRF, Secrets, Dependency audits, OWASP]
related:
  - { to: "project:task-api", why: "Use the checklist on your own project." }
  - { to: "chapter:agentic-ai/evaluation-guardrails", why: "What changes when a language model can act." }
versions: PyJWT 2.15 and pwdlib 0.4
checked: 2026-12-20
exercise:
  title: Attack your own API
  goal: "Try to break into the task API that you built, write down what worked, and fix it with a test for each hole."
  steps:
    - "Create two users. With the token of the first, call every route with ids that belong to the second."
    - "Send unexpected fields, such as `is_admin: true`, to every route that takes a body."
    - "Change one character in a token. Use an expired one. Use one signed with a different key."
    - "Try 100 wrong passwords in a minute."
    - "Run `uv run pip-audit` and Bandit, and read each finding."
    - "Turn each attack into a test that stays in the project."
  expected: "A list with at least eight attacks, the result of each, and a test that fails if the hole ever comes back."
  hints:
    - "Only attack systems that you own or have written permission to test. Anything else is a crime in most countries."
    - "An answer of 404 for somebody else's item reveals less than 403."
  checklist:
    - "No route reads or changes another user's data"
    - "Repeated failed sign-ins are slowed down"
    - "No secret is in the repository or its history"
    - "Error messages don't show a stack trace or a query"
  challenge: "Add sign-in with GitHub through OpenID Connect or OAuth, using a maintained library."
---

Two words that sound alike and aren't:

- **Authentication**: who are you?
- **Authorisation**: are you allowed to do this?

Most real holes are in the second. Someone signs in properly, changes `/invoices/41` to `/invoices/42`, and reads a stranger's invoice.

## Passwords

Never store a password, and never encrypt one. Encryption can be undone by whoever has the key. Store a **hash** made by an algorithm that's slow on purpose:

```python title="passwords.py" run
from pwdlib import PasswordHash

hasher = PasswordHash.recommended()          # Argon2

stored = hasher.hash("correct horse battery staple")
print(stored.split("$")[1])
print(stored == hasher.hash("correct horse battery staple"))
print(hasher.verify("correct horse battery staple", stored), hasher.verify("password123", stored))
```
```text
argon2id
False
True False
```

The same password gives a different hash each time, because a random **salt** is mixed in. So nobody can prepare a table of hashes in advance. SHA-256 and MD5 are the wrong tools: a graphics card tries billions of them per second.

Allow long passwords, don't demand special characters, and refuse those that are known from leaks. Slow down repeated failures. Give the same message for "unknown email" and "wrong password", so that nobody can find out who has an account. Best of all, support **passkeys**, or let a provider do the sign-in.

## Staying signed in

HTTP forgets you after each request. There are three ways to prove who you are again:

| | Session | JWT | API key |
|---|---|---|---|
| What the client holds | A random id | A signed statement | A long random string |
| Where the truth is | In your database or Redis | In the token itself | In your database, as a hash |
| Sign out at once | Yes, delete the session | No, it's valid until it expires | Yes, delete the key |
| Best for | Websites in a browser | Between services, mobile apps | Programs and scripts |

For a normal website, use sessions. They're simpler, and you can end them.

```python title="tokens.py" run
from datetime import UTC, datetime, timedelta

import jwt

SECRET = "use-a-long-random-value-from-the-environment"


def issue(user_id: int, minutes: int) -> str:
    expires = datetime.now(UTC) + timedelta(minutes=minutes)
    return jwt.encode({"sub": str(user_id), "exp": expires, "aud": "tasks-api"}, SECRET, algorithm="HS256")


def read(token: str) -> str:
    try:
        return jwt.decode(token, SECRET, algorithms=["HS256"], audience="tasks-api")["sub"]
    except jwt.ExpiredSignatureError:
        return "expired"
    except jwt.InvalidTokenError:
        return "invalid"


good = issue(7, minutes=15)
head, body, signature = good.split(".")
print(read(good), read(issue(7, minutes=-1)), read(f"{head}.{body}.{signature[::-1]}"))
print(jwt.decode(good, options={"verify_signature": False})["sub"], "can be read without the key")
```
```text
7 expired invalid
7 can be read without the key
```

A JWT is **signed, not secret**. Anyone can read its content, and only you can produce it. Three rules: always name the allowed algorithms when you decode; keep the lifetime short, around 15 minutes, with a refresh token that you can revoke; and never put anything private inside.

### Cookies

For a browser, put the session id or token in a cookie with these settings:

```python
response.set_cookie("session", value, httponly=True, secure=True, samesite="lax", max_age=3600)
```

`httponly` hides it from JavaScript, `secure` sends it only over HTTPS, and `samesite` stops most requests that another site triggers. Don't keep tokens in `localStorage`, where any script on the page can read them.

## Sign in with Google: OAuth and OpenID Connect

**OAuth 2.0** lets a person give an app limited access to their account somewhere else, without handing over the password. **OpenID Connect** adds "and this is who they are".

```flow TB "The authorisation code flow with PKCE"
u[Person] -> a*[Your app]: 1. sign in
a -> p[Google]: 2. redirect, with a challenge
p -> a: 3. sends back a short-lived code
a -> p: 4. code plus the secret half
p -> a: 5. tokens with the identity
a -> s+[Your own session]: 6. signed in
```

The code passes through the browser, where it could be seen, so on its own it's worthless. Only the app that started the process holds the matching half of the challenge. That's **PKCE**.

Use a maintained library such as Authlib, or a service. Don't write this yourself. Check the `state` value on the way back, register the exact redirect address, and ask for as few permissions as possible.

## Permissions

Check them on the server, in one place, for every request. A hidden button protects nothing.

```python title="permissions.py" run
from dataclasses import dataclass


@dataclass(frozen=True)
class User:
    id: int
    role: str = "member"


RIGHTS = {"member": {"task:read", "task:write"}, "viewer": {"task:read"}, "admin": {"task:read", "task:write", "user:delete"}}


def may(user: User, action: str, owner_id: int | None = None) -> bool:
    if action not in RIGHTS.get(user.role, set()):
        return False                                   # unknown role or action: no
    return owner_id is None or owner_id == user.id or user.role == "admin"


asha = User(7)
print(may(asha, "task:write", owner_id=7), may(asha, "task:write", owner_id=8), may(asha, "user:delete"), may(User(9, "intern"), "task:read"))
```
```text
True False False False
```

Refuse by default. An unknown role gets nothing, so a typo locks someone out rather than letting them in.

## The attacks you must know

**Injection.** User input becomes part of a command. The answer is the same everywhere: pass data separately. For SQL, that means parameters. For the shell, a list of arguments and never `shell=True`.

**Cross-site scripting (XSS).** Somebody saves `<script>` as their name, and it runs in every visitor's browser. Django and Jinja templates with autoescaping turn it into harmless text. Every `|safe` or `innerHTML` needs a good reason. A **Content Security Policy** header limits the damage.

**Cross-site request forgery (CSRF).** Another website makes the visitor's browser send a request to yours, cookie included. `samesite` cookies and CSRF tokens prevent it. Django does this for you.

**Mass assignment.** The client sends `"is_admin": true`, and your code copies every field. Use a separate input model that contains only what may be set.

**Server-side request forgery (SSRF).** Your app fetches an address that the user typed. They type the address of your cloud's metadata service, and get its credentials. Any feature with "import from URL" or a webhook address is affected:

```python title="ssrf.py" run
import ipaddress
import socket
from urllib.parse import urlsplit


def check_url(url: str) -> str:
    parts = urlsplit(url)
    if parts.scheme != "https" or not parts.hostname:
        raise ValueError("only https addresses")
    for *_, address in socket.getaddrinfo(parts.hostname, 443, type=socket.SOCK_STREAM):
        if not ipaddress.ip_address(address[0]).is_global:
            raise ValueError("private address refused")
    return url


for url in ("http://169.254.169.254/latest/meta-data/", "https://127.0.0.1/admin", "https://10.0.0.5/"):
    try:
        check_url(url)
    except ValueError as error:
        print(url, "->", error)
```
```text
http://169.254.169.254/latest/meta-data/ -> only https addresses
https://127.0.0.1/admin -> private address refused
https://10.0.0.5/ -> private address refused
```

This isn't complete: a name can point to a different address a moment later, and a redirect can lead inside. Turn redirects off, and run such requests from a network that can't reach your internal systems.

**Path traversal.** A file name like `../../etc/passwd`. Build the path, call `.resolve()`, and check it with `is_relative_to(folder)`.

**Unsafe deserialisation.** `pickle.loads` on data from outside runs the sender's code. Use JSON.

### CORS is not protection

Browsers stop a page on one domain from reading answers from another. **CORS** headers loosen that rule. They don't protect your API, since `curl` ignores them completely. Allow the exact addresses of your frontend, and never a `*` together with credentials.

## Secrets

- In development: an `.env` file that's listed in `.gitignore`.
- In production: the platform's secret store, such as AWS Secrets Manager.
- In CI: the encrypted secrets of the repository. Better still, short-lived access through OpenID Connect, with no stored key at all.
- Generate them with `python -c "import secrets; print(secrets.token_urlsafe(32))"`. Never use `random` for anything to do with security, because it's predictable.
- Compare them with `hmac.compare_digest`. A plain `==` can reveal, through tiny time differences, how much was right.

## Your dependencies are your code

Most of what you ship was written by others. Use a lock file. Turn on GitHub's Dependabot alerts. Run `pip-audit` in CI. Read the name twice before you install, because attackers publish packages with names one letter off. Be as suspicious of package names suggested by an AI assistant. Sometimes they don't exist, until somebody registers them.

## When it happens anyway

Log sign-ins, failures, changes of permission and exports, without logging passwords or tokens. Have a page that says who to call, how to revoke keys, and how to sign everyone out. Laws such as the GDPR give you 72 hours to report many kinds of data leak, and that isn't the moment to start thinking about it.

## Common mistakes

- **Inventing your own cryptography or sign-in scheme.** Every clever idea has been tried and broken.
- **Checking permissions only in the list, not in the detail route.** Attackers don't click. They call addresses.
- **Detailed errors in production.** Show an error number, and log the details.
- **"Nobody will find this address."** Scanners find it within hours.

## Summary

- Hash passwords with Argon2. Better, let someone else handle them.
- Sessions for websites, short-lived tokens between services.
- Check ownership in every route, on the server, and refuse by default.
- Keep data apart from commands, and don't trust addresses or file names from outside.

## References

- [OWASP Top 10](https://owasp.org/www-project-top-ten/) and the [OWASP Cheat Sheets](https://cheatsheetseries.owasp.org/)
- [FastAPI: security](https://fastapi.tiangolo.com/tutorial/security/)
- [PortSwigger Web Security Academy](https://portswigger.net/web-security): free labs that are legal to attack
- [OAuth 2.0 Security Best Current Practice](https://www.rfc-editor.org/rfc/rfc9700)
