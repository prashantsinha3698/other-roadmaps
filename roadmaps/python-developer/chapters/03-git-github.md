---
title: Git and GitHub
article: Keeping every version, and working with other people
description: Commits, branches, merges, conflicts, undoing mistakes and pull requests, explained through what Git really stores.
phase: 1
level: beginner
minutes: 360
requires: [getting-started, linux-bash]
why: From here on, everything you write is worth keeping. Start using Git now, while the projects are small, and by the time you need to undo something in a hurry you'll know how.
objectives:
  - "Record work in small commits with messages that help later"
  - "Use branches, and resolve a merge conflict calmly"
  - "Choose the right way to undo a change"
  - "Open a pull request and review one"
outcome: Your work lives on GitHub in small steps, and you can get back to any of them.
topics: [Commits, Staging area, Branches, Merge, Rebase, Conflicts, .gitignore, Undo, Remotes, Pull requests, Code review, SSH keys, Tags]
related:
  - { to: "chapter:ci-cd", why: "Make GitHub run your tests on each push." }
  - { to: "chapter:claude-developer/claude-code", why: "Small commits are also what makes an AI coding tool safe to use." }
versions: Git 2.50 or newer
checked: 2026-12-20
exercise:
  title: Break a repository, then fix it
  goal: "Create a repository, cause the three accidents everyone has, and recover from each one."
  steps:
    - "Create a repository with a `README.md` and a small Python file. Make five commits."
    - "On two branches, change the same line in different ways. Merge them, and resolve the conflict by hand."
    - "Commit a file called `secrets.env` by mistake, with a made-up value. Remove it from the next commit and add it to `.gitignore`."
    - "Delete a commit with `git reset --hard HEAD~1`, then bring it back with `git reflog`."
    - "Push to GitHub, open a pull request from a branch, and review your own diff line by line."
  expected: "All five commits are back, the conflict is resolved, and the secret file is no longer tracked."
  hints:
    - "`git log --oneline --graph --all` shows where every branch is. Run it after each step."
    - "`git show HEAD~2:secrets.env` still prints the old file. That's the lesson of step 3."
  checklist:
    - "Each commit message finishes the sentence “This commit will…”"
    - "You can explain why the secret has to be replaced even though the file is gone"
    - "You recovered the deleted commit without a search engine"
  challenge: "Use `git bisect` to find which of 20 commits broke a test."
---

Git is easier when you know what it keeps. A **commit** is a full snapshot of your project, with an author, a message and a pointer to the commit before it. A **branch** is only a movable name for one commit. Nearly every command either adds a snapshot or moves a name.

## Set up once

```bash
git config --global user.name "Asha Rao"
git config --global user.email "asha@example.com"
git config --global init.defaultBranch main
git config --global pull.ff only
```

The email goes into every commit, where anyone can read it. GitHub can give you a private address for this under Settings, Emails.

To connect to GitHub, create an SSH key with `ssh-keygen -t ed25519`, and add the **public** half (the file that ends in `.pub`) to your GitHub account. The other half never leaves your machine.

## The daily loop

```bash
git status                  # what's changed?
git diff                    # show me the changes
git add tally.py            # choose what goes in
git commit -m "Reject negative amounts"
git push
```

There are three places a change can be, and that's what confuses most beginners:

```flow LR "A change moves from left to right"
w[Working folder|files as you see them] -> s*[Staging area|what goes in next]: git add
s -> c[Local repository|commits]: git commit
c -> r+[GitHub|shared commits]: git push
```

The middle step exists so that you can make two tidy commits out of one messy afternoon. `git add -p` goes through your changes piece by piece and asks about each.

**What makes a good commit?** One change that stands on its own, with a message that gives the reason. "Fix bug" tells you nothing in six months. "Treat an empty amount as zero, because the bank's export leaves it blank" tells you whether it's safe to remove.

## Ignore what doesn't belong

```text title=".gitignore"
.venv/
__pycache__/
.env
*.sqlite3
.DS_Store
```

Commit this file first. Virtual environments can be rebuilt from the lock file, and secrets must never be in the history.

> [!WARNING]
> Deleting a secret in a later commit doesn't remove it. The old snapshot still has it, and on a public repository, bots find keys within minutes. If it happens, **revoke the key first**. Cleaning up the history comes second.

## Branches and merging

```bash
git switch -c add-budget        # new branch, and go to it
# work, commit
git switch main
git merge add-budget
git branch -d add-budget        # the name goes, the commits stay
```

If `main` hasn't moved, Git slides the name forward, which is called a **fast-forward**. If both sides have new commits, Git combines them in a **merge commit** with two parents.

### When Git can't decide

If both branches changed the same lines, Git stops and marks the place:

```text
<<<<<<< HEAD
LIMIT = 500
=======
LIMIT = 750
>>>>>>> add-budget
```

Nothing is broken. Git is asking a question that only a person can answer. Edit the file so that it says what it should, remove the three marker lines, run your tests, then `git add` the file and `git commit`. If you'd rather think about it later, `git merge --abort` puts everything back.

Small branches that live for a day or two rarely have conflicts. Branches that live for a month always do.

### Merge or rebase?

`git rebase main` takes your commits and replays them on top of the latest `main`, so that the history becomes a straight line. It makes **new** commits that replace the old ones. That gives one rule: rebase your own unpushed work as much as you like, and don't rebase commits that other people have already pulled.

## Undoing things

This is the table to bookmark.

| You want to | Use |
|---|---|
| Throw away edits in a file you haven't staged | `git restore file.py` |
| Take a file out of the staging area | `git restore --staged file.py` |
| Fix the last commit's message or add a forgotten file | `git commit --amend`, if you haven't pushed |
| Undo a commit that others already have | `git revert <commit>`, which adds an opposite commit |
| Drop your last local commit but keep the changes | `git reset --soft HEAD~1` |
| Put work aside for a moment | `git stash`, then `git stash pop` |
| Find a commit you thought was gone | `git reflog` |

`git restore` and `git reset --hard` destroy work that was never committed, and nothing can bring that back. Committed work is very hard to lose: `git reflog` remembers where your branches pointed for weeks. So when in doubt, commit first, and tidy up afterwards.

## Working through GitHub

A **remote** is a copy of the repository somewhere else, usually called `origin`. `git fetch` downloads what's new without touching your files. `git pull` does that and then updates your branch.

The usual way for a team to work:

1. Branch from an up-to-date `main`.
2. Push the branch, and open a **pull request**.
3. Automatic checks run, and a colleague reads the diff.
4. You answer, push fixes, and merge.
5. Everybody pulls.

Write the description for someone with no context: what changes, why, and how you tested it. Keep it under about 400 changed lines, because reviewers stop reading carefully after that.

**Reviewing** is a skill too. Look for wrong behaviour first, then missing tests, then names. Leave style to the formatter. Ask questions instead of giving orders, as in "What happens if the list is empty?"

In the repository settings, protect `main`, so that nobody can push to it directly and the checks must pass. Do it even when you work alone.

## Your GitHub profile is part of your CV

People who consider hiring you will look. Three finished projects beat thirty abandoned ones. Each needs a README that says what it does, shows a picture or some output, and gives the commands to run it. Pin them to your profile. Regular commits over several months show something that no certificate can.

## Common mistakes

- **Committing once a day, with everything in it.** You can't undo half of it. Commit whenever the tests pass.
- **`git push --force` on a shared branch.** You may erase a colleague's work. `--force-with-lease` at least refuses if someone else has pushed.
- **Committing large data files.** They stay in the history for ever, and every clone downloads them. Keep data elsewhere, or use Git LFS.
- **Fixing problems by deleting the folder and cloning again.** It works, until the work you hadn't pushed was in there.

## Summary

- A commit is a snapshot, and a branch is a name that points to one.
- Commit small, with the reason in the message.
- Revert what's shared. Reset only what's yours.
- A leaked secret must be revoked, not just deleted.

## References

- [Pro Git](https://git-scm.com/book/en/v2), chapters 1 to 3
- [Connecting to GitHub with SSH](https://docs.github.com/en/authentication/connecting-to-github-with-ssh)
- [GitHub flow](https://docs.github.com/en/get-started/using-github/github-flow)
- [Learn Git Branching](https://learngitbranching.js.org/), an interactive game
