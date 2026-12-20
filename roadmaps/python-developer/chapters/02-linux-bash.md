---
title: The terminal, Linux and Bash
article: Finding your way around the machine your code will run on
description: Files, permissions, pipes, processes and small Bash scripts, so that a server with no mouse and no windows doesn't slow you down.
phase: 1
level: beginner
minutes: 420
requires: [getting-started]
why: You've already typed commands to run Python. Nearly every server runs Linux, and Docker, GitHub Actions and the cloud all hand you a terminal, so a week here pays off in every later phase.
objectives:
  - "Move around, search and change files without a file manager"
  - "Join small commands with pipes to answer a question about a log"
  - "Read and set permissions, and stop a process that won't end"
  - "Write a Bash script that stops at the first error"
outcome: You can open a terminal on an unfamiliar Linux machine, find the log, find the problem and fix a file.
topics: [Shell, Files and paths, Pipes, grep, Permissions, sudo, Processes, Environment variables, PATH, apt, Bash scripts, Exit codes, cron]
related:
  - { to: "chapter:servers-networking", why: "The same commands, on a server that other people use." }
  - { to: "chapter:docker-in-depth", why: "A container is a small Linux system, and you debug it with these tools." }
versions: Ubuntu 26.04 LTS and Bash 5
checked: 2026-12-20
exercise:
  title: A backup script you'd trust
  goal: "Write a Bash script that backs up a folder, keeps the newest five copies, and says clearly when something goes wrong."
  steps:
    - "Take the folder to back up as the first argument. Print how to use the script if it's missing."
    - "Create a `.tar.gz` with the date and time in its name, inside `~/backups`."
    - "Delete the oldest archives, so that five remain."
    - "Run it with a folder that doesn't exist. Check the exit code with `echo $?`."
    - "Schedule it with `cron`, and send its output to a log file."
  expected: "Six runs leave five archives. A wrong folder prints one clear line and gives a non-zero exit code, and no empty archive is left behind."
  hints:
    - "`ls -1t` lists files with the newest first, and `tail -n +6` prints everything from the sixth line on."
    - "Print what you would delete before you delete it. Swap `rm` for `echo` until you trust the list."
  checklist:
    - "The script starts with `set -euo pipefail`"
    - "Every variable is inside double quotes"
    - "It works on a folder with a space in its name"
    - "You restored one archive and looked at the files"
  challenge: "Write the same thing in Python with `pathlib` and `tarfile`. Which version would you rather change in a year?"
---

A server has no desktop. You connect to it, get a line of text and a blinking cursor, and that's the whole interface. It looks unfriendly and turns out to be fast, because everything you can do once you can also put in a file and do again.

> [!NOTE]
> On macOS, the Terminal app is close enough to Linux for this chapter. On Windows, install **WSL** by running `wsl --install`, which gives you a real Ubuntu. Work inside that, not in PowerShell.

## Where am I, and what's here?

```bash
pwd                     # the folder you're in
ls -lah                 # everything here, with sizes and hidden files
cd projects/tally       # go into a folder, relative to this one
cd ..                   # up one level
cd ~                    # home
cd -                    # back to where you just were
```

A path that starts with `/` is **absolute**: it means the same thing wherever you are. Anything else is **relative** to the current folder. Many "file not found" errors in Python come from mixing these up, because a relative path depends on where you started the program, not on where the script lives.

Press Tab to complete a name and Ctrl+R to search your history. These two keys save more typing than any other trick.

| Folder | What lives there |
|---|---|
| `/home/asha` | One person's files, also written `~` |
| `/etc` | Settings for the system and its services |
| `/var/log` | Logs |
| `/tmp` | Scratch space, emptied regularly |
| `/usr/bin` | Installed programs |

## Making, copying and deleting

```bash
mkdir -p data/raw       # -p makes the parents too
touch notes.txt         # an empty file
cp notes.txt copy.txt
cp -r data data-old     # a folder needs -r
mv copy.txt data/       # move, or rename
rm data/copy.txt
rm -r data-old
```

> [!WARNING]
> `rm` has no recycle bin. Before you delete with a pattern such as `rm *.log`, run `ls *.log` and read the list. Never run an `rm -rf` line you copied from somewhere without understanding each part of it.

## Reading files, and finding things in them

```bash
less app.log            # scroll; / searches, q quits
head -n 20 app.log      # the start
tail -f app.log         # the end, and keep watching
grep -n "ERROR" app.log # matching lines, with line numbers
grep -ri "timeout" src/ # every file below src, ignoring case
find . -name "*.py" -mtime -1   # Python files changed in the last day
```

`tail -f` in one window while you click around in another is still one of the best debugging tools there is.

## Pipes: small tools, joined up

Each command does one job. The `|` sign sends the output of one into the next. Suppose a web server writes lines like these:

```text
10.0.0.4 GET /tasks 200
10.0.0.9 GET /tasks 500
10.0.0.4 POST /login 401
10.0.0.4 POST /login 401
```

Which address fails to sign in most often?

```bash
grep " 401" access.log | cut -d' ' -f1 | sort | uniq -c | sort -rn | head
```

Read it from left to right: keep the 401 lines, take the first field, sort so that equal ones touch, count each run, sort by the count, show the top. You've just written a report without opening an editor.

```flow LR "Each command reads what the one before it wrote"
f~[access.log] -> g[grep|keep 401s]
g -> c[cut|first field]
c -> s[sort and uniq -c|count each]
s -> h+[sort -rn|most first]
```

Three more signs to know:

- `>` writes output to a file and **replaces** what was there. `>>` adds to the end.
- `2>` redirects error messages, which travel separately from normal output. `2>&1` joins them.
- `<` feeds a file to a command.

## Who's allowed to do what

`ls -l` starts each line with something like `-rwxr-x---`. Skip the first character, then read three groups of three: the owner, the group, and everybody else. Each can have **r**ead, **w**rite and e**x**ecute.

```bash
chmod +x backup.sh      # allow it to be run
chmod 600 ~/.ssh/id_ed25519   # only I may read or write this
chown asha:asha report.csv    # change the owner
```

In the number form, read is 4, write is 2 and execute is 1, added up per group. So `600` is read and write for the owner and nothing for anyone else, which is what SSH insists on for a private key.

`sudo` runs one command as the administrator, **root**. If a command fails with "permission denied", don't add `sudo` by reflex. Ask first why you aren't allowed. `sudo pip install` is the classic example: it "works", and it changes the Python that your operating system depends on.

## Processes

```bash
ps aux | grep python    # what's running
top                     # live view; q quits
kill 4821               # ask process 4821 to stop
kill -9 4821            # force it, with no chance to clean up
lsof -i :8000           # who's using port 8000?
```

Try a plain `kill` first. It sends a signal that a program can catch to finish its work and close its files. `-9` can't be caught, so half-written files stay half-written.

"Address already in use" when you start a web app means that an older copy is still running. The last command finds it.

## Environment variables and PATH

Variables that a program inherits from its shell are called **environment variables**. They're how you give an app its settings and secrets without writing them into the code.

```bash
export TALKATIVE=1      # for this shell and whatever it starts
TALKATIVE=1 uv run app.py   # for this one command
echo "$PATH"
which python3
```

`PATH` is the list of folders the shell searches when you type a name. "Command not found" means that the program isn't installed, or that its folder isn't on this list. Lines in `~/.bashrc` (or `~/.zshrc` on a Mac) run in every new shell, so that's where permanent changes go.

## Installing software

Ubuntu and Debian use `apt`:

```bash
sudo apt update                 # refresh the list of what exists
sudo apt install -y ripgrep jq  # install two tools
sudo apt upgrade                # update what you have
```

`jq` is worth having straight away. It reads JSON the way `grep` reads text, for example `curl -s https://api.github.com/repos/python/cpython | jq .stargazers_count`.

## Your first real script

```bash title="backup.sh"
#!/usr/bin/env bash
set -euo pipefail

if [[ $# -ne 1 ]]; then
  echo "Usage: backup.sh FOLDER" >&2
  exit 2
fi

source_dir="$1"
target="$HOME/backups"
stamp="$(date +%Y-%m-%d_%H%M%S)"

if [[ ! -d "$source_dir" ]]; then
  echo "No such folder: $source_dir" >&2
  exit 1
fi

mkdir -p "$target"
tar -czf "$target/$stamp.tar.gz" -C "$(dirname "$source_dir")" "$(basename "$source_dir")"
echo "Saved $target/$stamp.tar.gz"
```

Line 2 matters more than it looks. Without it, Bash carries on after an error:

- `-e` stops at the first command that fails.
- `-u` treats an unset variable as an error, so a typo doesn't turn `rm -r "$folder/"` into `rm -r "/"`.
- `-o pipefail` makes a pipe fail if any part of it fails, not only the last.

The quotes matter as well. Without them, a folder called `my files` becomes two arguments. Run your scripts through [ShellCheck](https://www.shellcheck.net/), which catches this and many other traps.

Every command ends with an **exit code**: 0 for success, anything else for failure. `echo $?` shows the last one. `&&` runs the next command only after a success, and `||` only after a failure. CI systems decide between a green tick and a red cross by this number, so a script that fails and still returns 0 is a script that lies.

## Running things on a schedule

`crontab -e` opens your list of scheduled jobs. The five fields are minute, hour, day of the month, month and weekday:

```bash
# every day at 02:30
30 2 * * * /home/asha/bin/backup.sh /home/asha/notes >> /home/asha/backup.log 2>&1
```

Cron runs with almost no environment, so use full paths. Most "it works by hand but not in cron" problems are a missing `PATH` or a relative path.

## Common mistakes

- **Working as root all day.** One wrong command then affects the whole machine. Use your own account, and `sudo` when you need it.
- **`chmod 777` to make an error go away.** That lets every user and every compromised program change the file.
- **Editing a file that's generated.** Check for a comment at the top that says which tool writes it.
- **Pasting a `curl … | sudo bash` line unread.** Open the script in a browser first.

## Bash or Python?

Use Bash to start other programs in order: build, copy, restart. Move to Python once you need a data structure, a calculation, proper error handling or tests. If a Bash script passes 50 lines or contains an `if` inside a loop inside an `if`, rewrite it. Python's `subprocess.run(["git", "status"], check=True)` covers the rest.

## Summary

- Know where you are, and whether a path is absolute or relative.
- Small commands and pipes answer most questions about a log.
- Permission errors are information. Find out why before you reach for `sudo`.
- Start every Bash script with `set -euo pipefail`, quote your variables, and return an honest exit code.

## References

- [Ubuntu: the Linux command line for beginners](https://ubuntu.com/tutorials/command-line-for-beginners)
- [GNU Bash manual](https://www.gnu.org/software/bash/manual/bash.html)
- [The Missing Semester of Your CS Education](https://missing.csail.mit.edu/), a free course from MIT on exactly these tools
- [Install WSL](https://learn.microsoft.com/en-us/windows/wsl/install)
