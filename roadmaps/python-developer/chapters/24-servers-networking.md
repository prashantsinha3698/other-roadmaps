---
title: Networking and Linux servers
article: What happens between a browser and your Python code
description: DNS, TCP, HTTP and TLS, then a real server with SSH, a firewall, systemd, Nginx and HTTPS, set up by hand once so you understand the rest.
phase: 5
level: intermediate
minutes: 600
requires: [linux-bash, fastapi, web-security]
why: Platforms hide the server from you until something breaks. If you've put an app on a plain Linux machine once, then Docker, Kubernetes and AWS are variations of something you know.
objectives:
  - "Follow a request from the address bar to your code and back"
  - "Find out which part of the way is broken"
  - "Set up a server that only accepts what it should"
  - "Run a Python app as a service behind Nginx, with HTTPS"
outcome: Your API runs on a server you configured, under your own domain, and comes back by itself after a restart.
topics: [IP addresses, Ports, DNS, TCP, HTTP, TLS, SSH, Firewalls, systemd, Nginx, Reverse proxy, Load balancing, Gunicorn, Uvicorn, Certificates, curl]
related:
  - { to: "chapter:linux-bash", why: "The commands that you'll use all the time here." }
  - { to: "chapter:aws-core", why: "The same parts, with Amazon's names on them." }
versions: Ubuntu 26.04 LTS
checked: 2026-12-20
exercise:
  title: A server from nothing
  goal: "Put your task API on a fresh Linux server with HTTPS, then write down every step so that you could do it again in 30 minutes."
  steps:
    - "Rent the smallest server from any provider, or start an Ubuntu virtual machine with Multipass for free."
    - "Create your own user, sign in with a key, and turn off sign-in by password and as root."
    - "Allow only SSH, HTTP and HTTPS through the firewall."
    - "Run the app as a systemd service under a user without rights."
    - "Put Nginx in front, point a domain at the server, and get a certificate with Certbot."
    - "Restart the machine. Kill the app's process. Check that both recover without you."
  expected: "`https://your-domain/docs` works. Port 8000 can't be reached from outside. After a restart, the app is back within a minute."
  hints:
    - "Keep a second SSH window open while you change the SSH settings, so you can't lock yourself out."
    - "A 502 from Nginx means that Nginx works and your app doesn't. Look at `journalctl -u tasks`."
  checklist:
    - "`ss -tlnp` shows nothing unexpected on a public address"
    - "The app doesn't run as root"
    - "Security updates install themselves"
    - "Your notes are complete enough for a colleague"
  challenge: "Write your notes as an Ansible playbook, and set up a second server with it."
---

## What happens when you open a page

You type `https://tasks.example.com/docs` and press Enter:

```flow TB "Six stops, and each can fail in its own way"
b[Browser] -> dns[DNS|which address is that?]
dns -> tcp[TCP|connect to port 443]
tcp -> tls*[TLS|prove who you are, encrypt]
tls -> nginx[Nginx|which app?]
nginx -> app[Uvicorn|your Python code]
app -> db+[Database]
```

1. **DNS** turns the name into an IP address. The answer is kept for a while, which is why a change takes time to be seen everywhere.
2. **TCP** opens a reliable connection to that address and **port**. A port is a number that says which program is meant: 22 for SSH, 80 for HTTP, 443 for HTTPS, 5432 for PostgreSQL.
3. **TLS** checks the certificate and agrees on a key. From here on, nobody in between can read along.
4. The **web server** receives the HTTP request and passes it on.
5. Your code runs, and the answer goes back the same way.

### Addresses

`127.0.0.1` is the machine itself. `0.0.0.0` means "on all network cards", so a server that listens there can be reached from outside. Addresses that start with `10.`, `192.168.` or `172.16.` to `172.31.` are private and don't exist on the internet. The notation `10.0.1.0/24` describes a range: the first 24 bits are fixed, which leaves 256 addresses.

This one detail explains an error that everybody meets in Docker. An app that listens on `127.0.0.1` inside a container can't be reached from outside it.

You can look at all of this from Python, without any framework:

```python title="http_by_hand.py" run
import socket
import threading

server = socket.create_server(("127.0.0.1", 0))             # 0 means: any free port
port = server.getsockname()[1]


def answer_one() -> None:
    connection, _ = server.accept()
    with connection:
        request = connection.recv(1024).decode()
        print("server got:", request.splitlines()[0])
        body = "hello"
        connection.sendall(f"HTTP/1.1 200 OK\r\nContent-Length: {len(body)}\r\nConnection: close\r\n\r\n{body}".encode())


thread = threading.Thread(target=answer_one)
thread.start()
with socket.create_connection(("127.0.0.1", port), timeout=2) as client:
    client.sendall(b"GET /docs HTTP/1.1\r\nHost: localhost\r\n\r\n")
    print("client got:", client.recv(1024).decode().splitlines())
thread.join()
```
```text
server got: GET /docs HTTP/1.1
client got: ['HTTP/1.1 200 OK', 'Content-Length: 5', 'Connection: close', '', 'hello']
```

HTTP is text over a connection. Every web framework is built on this.

## Which part is broken?

Go through the stops in order. Each command tests one more of them:

```bash
dig +short tasks.example.com        # DNS: is there an address, and is it the right one?
nc -vz tasks.example.com 443        # TCP: does anything answer on this port?
curl -v https://tasks.example.com/health   # TLS and HTTP, with every detail
ss -tlnp                            # on the server: who listens on which port and address?
journalctl -u tasks -n 50           # on the server: what does the app say?
```

| What you see | What it means |
|---|---|
| Could not resolve host | DNS: wrong name, or not updated yet |
| Connection refused | The machine is there, but nothing listens on the port |
| Connection timed out | Usually a firewall, silently throwing packets away |
| Certificate error | Expired, or issued for another name |
| 502 Bad Gateway | The web server can't reach your app |
| 504 Gateway Timeout | Your app took too long |

"Refused" and "timed out" look alike and mean opposite things. Remembering that saves hours.

## A server that's safe from the first hour

A new server on the internet gets its first attacks within minutes. Nobody is after you in particular. Programs try every address.

```bash
# as root, once
adduser asha && usermod -aG sudo asha
rsync --archive --chown=asha:asha ~/.ssh /home/asha
# now sign in as asha in a second window, and only continue if that works

sudo apt update && sudo apt upgrade -y
sudo apt install -y unattended-upgrades ufw nginx
sudo ufw allow OpenSSH && sudo ufw allow 'Nginx Full' && sudo ufw enable
```

```text title="/etc/ssh/sshd_config.d/hardening.conf"
PasswordAuthentication no
PermitRootLogin no
```

Check the file with `sudo sshd -t`, then run `sudo systemctl reload ssh`. With keys only, guessing passwords is pointless. The database isn't in the firewall's list, and that's right: it should never be open to the internet. If you need to reach it, use a tunnel, `ssh -L 5432:localhost:5432 asha@server`.

On your own machine, a few lines in `~/.ssh/config` save a lot of typing:

```text title="~/.ssh/config"
Host tasks
  HostName 203.0.113.10
  User asha
  IdentityFile ~/.ssh/id_ed25519
```

## Keep the app running: systemd

If you start the app by hand, it dies when you sign out. **systemd** starts it at boot, restarts it after a crash and collects its output.

```text title="/etc/systemd/system/tasks.service"
[Unit]
Description=Tasks API
After=network-online.target postgresql.service

[Service]
User=tasks
WorkingDirectory=/opt/tasks
EnvironmentFile=/etc/tasks.env
ExecStart=/opt/tasks/.venv/bin/uvicorn tasks.main:app --host 127.0.0.1 --port 8000 --workers 2
Restart=always
RestartSec=3
NoNewPrivileges=true
ProtectSystem=strict

[Install]
WantedBy=multi-user.target
```

```bash
sudo useradd --system --no-create-home tasks
sudo chmod 600 /etc/tasks.env
sudo systemctl daemon-reload
sudo systemctl enable --now tasks
systemctl status tasks
journalctl -u tasks -f
```

The app has its own user without rights. If someone breaks into it, they can't do much. It listens only on `127.0.0.1`, so every request has to come through Nginx.

**How many workers?** One Python process uses one core at most. Start with one per core, and watch the memory. Uvicorn speaks **ASGI**, for FastAPI. Gunicorn speaks **WSGI**, for Django and Flask, and can manage other kinds of workers too.

## Nginx in front

Why not put Uvicorn straight on port 443? A web server handles certificates, serves static files quickly, protects your app from slow clients, and can send requests to several copies of it.

```text title="/etc/nginx/sites-available/tasks"
upstream tasks_app {
    server 127.0.0.1:8000;
}

server {
    server_name tasks.example.com;
    client_max_body_size 5m;

    location / {
        proxy_pass http://tasks_app;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 30s;
    }
}
```

```bash
sudo ln -s /etc/nginx/sites-available/tasks /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d tasks.example.com
```

`nginx -t` checks the file before anything happens. Make a habit of it. **Certbot** gets a free certificate from Let's Encrypt, changes the configuration and renews it automatically. Test the renewal with `sudo certbot renew --dry-run`.

Behind a proxy, your app sees every request coming from `127.0.0.1`. The real address is in `X-Forwarded-For`. Start Uvicorn with `--proxy-headers`, and only believe that header when it comes from your own proxy, because anyone can send it.

Add a second line to `upstream`, and you have a **load balancer**. Requests then take turns between the copies. That works only if the app keeps nothing in its own memory between requests, so sessions go into Redis or the database.

**Caddy** is a newer alternative. It gets certificates without being asked, and its configuration for this whole example is three lines.

## Putting out a new version

```bash title="deploy.sh"
#!/usr/bin/env bash
set -euo pipefail
cd /opt/tasks
git fetch --tags
git checkout --quiet "$1"
uv sync --locked --no-dev
uv run alembic upgrade head
sudo systemctl restart tasks
curl --fail --silent --retry 10 --retry-connrefused --retry-delay 1 http://127.0.0.1:8000/health
```

That's a complete deployment for a small app: one tagged version, locked packages, migrations, restart, check. Going back means running it with the previous tag, as long as your migrations don't remove anything the old version needs.

What's missing is obvious. The app is gone for a few seconds, the server is a single point of failure, and it has slowly become unique, since nobody remembers everything that was installed on it. Containers solve the last of these, and that's the next step.

## Common mistakes

- **`--host 0.0.0.0` on a server without a firewall.** Your app, or your database, is now public.
- **Running as root because of port 80.** That's Nginx's job.
- **No limit for logs.** The disk fills up, and then everything stops at the same time. `journald` has limits you can set, and `df -h` belongs in your monitoring.
- **Changes by hand without notes.** In a year, nobody can rebuild the machine.

## Do you need your own server?

Platforms such as Railway, Render or Fly.io, or a cloud container service, do all of this for you. For a small team they're usually the better choice, since someone has to install the updates on a server at Christmas as well. Do it by hand once for what you learn. Then decide.

## Summary

- A request passes DNS, TCP, TLS, the web server, the app and the database. Test in that order.
- Refused means nobody is listening. Timed out means something is blocking.
- Keys instead of passwords, a firewall, automatic updates, an app without rights.
- systemd keeps it running, and Nginx stands in front.

## References

- [How DNS works](https://howdns.works/), a comic
- [MDN: an overview of HTTP](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Overview)
- [Nginx beginner's guide](https://nginx.org/en/docs/beginners_guide.html) and [Certbot](https://certbot.eff.org/)
- [Uvicorn deployment](https://www.uvicorn.org/deployment/)
- [Ubuntu Server documentation](https://documentation.ubuntu.com/server/)
