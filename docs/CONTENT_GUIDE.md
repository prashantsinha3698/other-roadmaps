# Writing content

Everything a roadmap says lives in `roadmaps/<slug>/`. The exact fields are in `src/lib/schema.ts`; a mistake fails the build and names the file.

## Add a fourth roadmap

1. Create `roadmaps/<slug>/` with `roadmap.yaml`, `videos.yaml`, `resources.yaml`, `interview.yaml`, `chapters/`, `quizzes/`, `projects/`.
2. Give it a new `order` and a unique `storageKey` (`roadmap_<name>_progress`). Never change the key after launch: it's where readers' progress lives.
3. Run `npm run share` for its preview image, then `npm test && npm run build`.
4. Deploy this app. Then, in the main site, add an entry to `src/content/roadmaps.ts` with `app: "other-roadmaps"`, and two screenshots. That covers the card, routing, the sitemap, `robots.txt` and `llms.txt`.

## Chapters: `chapters/NN-<slug>.md`

The number sets the order. The slug is the URL, so don't rename it after launch. Each chapter needs `quizzes/<slug>.yaml`.

- Article sections are `##`. They become the contents list.
- Link inside the platform with `[text](chapter:slug)`, `[text](chapter:agentic-ai/slug)`, `[text](project:slug)` or `[text](guide:slug)`. Broken links fail the build.
- Callouts: `> [!NOTE]`, `> [!TIP]`, `> [!WARNING]` on their own first line.
- An HTML comment such as `<!-- EDITOR: … -->` never reaches the page. Use it where a personal observation belongs.

### Code blocks

````
```python title="app.py" run
print("hi")
```
```text
hi
```
````

- `run`: `npm run check:code` runs it, and compares what it prints with the `text` block right after it, if there is one.
- `check`: type-checked against the real library, not run (it needs an API key or a server).
- Neither: a fragment. Keep these short.
- `title="…"`: the file name shown above the code. Blocks in one article that share a `title` directory can import each other.

### Diagrams

````
```flow LR "Caption"
user[You] -> app*[Your app]: question
app --> log~[Log|append-only]
```
````

`*` accent, `+` green, `~` muted. `|` starts a second line. `-->` is dashed. Use `TB` when there are more than five steps in a row.

## Voice

Plain English, concrete examples, clear limits. No invented experience, results or endorsements. Say what's documented, and mark what's a recommendation.

## Weeks and certifications

- Give each week in `roadmap.yaml` an `id`. Progress for free-text tasks is saved under `wk:<id>:<position>`. Without an `id` it's the week's number, so a new week in the middle would move readers' ticks. Never change an `id`, and add new free-text tasks at the end of the list.
- `certifications.yaml` is optional. `by` names the providers in the disclaimer, `description` is for search engines, `exams` are covered in detail, and `others` are only listed.

## Videos

Only add a video after opening it. `title`, `creator`, `seconds` and `published` come from YouTube. Start and end times come from the creator's own chapter list or from watching, never from a guess. `npm run check:links` confirms each one still exists.
