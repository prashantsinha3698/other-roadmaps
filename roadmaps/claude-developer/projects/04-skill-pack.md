---
title: A pack of three Agent Skills
description: "Three Skills for Claude Code: Salesforce development, Python review and documentation, tested and shared as one plugin."
problem: "Every developer in a team explains the same standards to Claude Code, each a little differently, and the results vary."
usecase: "A team's shared standards, installed with one command and improved through pull requests."
level: intermediate
hours: 10 to 14 hours
requires: [claude-md-skills-hooks]
stack: [Claude Code, Agent Skills, Markdown, Python or shell scripts]
requirements:
  - "A Salesforce development Skill: bulk-safe Apex, access checks, tests with 200 records"
  - "A Python review Skill: finds real problems, orders them, and says so if there are none"
  - "A documentation Skill: writes from the code, and marks what it couldn't confirm"
  - "Each `SKILL.md` is under 200 lines, with details in separate files"
  - "At least one Skill has a script for a step that should be exact"
  - "All three installed as one plugin, with a version and a change log"
steps:
  - { title: Collect examples, text: "For each Skill, find five real tasks where the result without it wasn't good enough. Keep them as test cases." }
  - { title: Write the smallest version, text: "Only what was missing in those five tasks. Don't explain what the model knows." }
  - { title: Test the trigger, text: "Write ten requests: five that should start the Skill and five that shouldn't. Adjust the description until they behave." }
  - { title: Test the effect, text: "Run the five tasks with and without the Skill, and compare the results side by side." }
  - { title: Move details out, text: "Put long references into their own files, and tell the Skill when to read them." }
  - { title: Package it, text: "Make a plugin, install it in a second project, and have somebody else try it." }
result: "A colleague installs the plugin, asks for a review of their branch, and gets findings in your format."
tests:
  - "The trigger table: ten requests for each Skill, with expected and actual behaviour"
  - "Before and after for five tasks for each Skill"
  - "Scripts have ordinary unit tests"
  - "The plugin works in a project it's never seen"
challenges:
  - ["The Skill starts for everything", "The description is too general. Name file types and situations, and say what it isn't for."]
  - ["Results get worse with the Skill", "It may be too strict or too long. Remove rules one at a time, and test again."]
extensions:
  - "Add a hook that blocks production deployments"
  - "Try the Skills in another tool that supports the open format"
  - "Let CI run the script tests, and check that each `SKILL.md` has a description"
run: ["claude --plugin-dir ./skill-pack   # try it without installing", "/skill-pack:python-review   # inside Claude Code"]
---

## How it fits together

```flow LR "Only the descriptions are always loaded"
req[Your request] -> d*[Descriptions|always loaded]
d -> s1[salesforce-dev]
d -> s2[python-review]
d -> s3[write-docs]
s2 -> ref[database.md|read if needed]
s3 -> script[list_public_api.py|run, not read]
```

## Folder structure

```text
skill-pack/
├── .claude-plugin/plugin.json
├── skills/
│   ├── salesforce-dev/
│   │   ├── SKILL.md
│   │   └── testing.md
│   ├── python-review/
│   │   ├── SKILL.md
│   │   └── database.md
│   └── write-docs/
│       ├── SKILL.md
│       └── scripts/list_public_api.py
├── tests/triggers.md
└── CHANGELOG.md
```

[Chapter 7](chapter:claude-md-skills-hooks) has first versions of two of these Skills. Start from them, and change them to fit the problems you really have.
