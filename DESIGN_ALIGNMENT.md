# Design alignment

Source of truth: `prashantsinha-dev/src/app/globals.css`, read on 15 December 2026. Values are copied into `src/app/tokens.css`, not imported, so a deploy of one app can never break the other. If the main site's palette changes, change `tokens.css` to match.

## 1. Brand colours

| Token | Light | Dark (default) | Used for |
|---|---|---|---|
| `--accent` | `#c0391e` | `#ff5e3d` | Current item, links, primary button |
| `--accent-ink` | `#ffffff` | `#0e1012` | Text on accent |
| `--accent-wash` | 8% accent | 12% accent | Selected background |
| `--green` | `#2e6b5b` | `#3d8b77` | Done, correct |
| `--green-wash` | `#dce8e0` | 16% green | Done background |

## 2. Typography

| Token | Font | Used for |
|---|---|---|
| `--font-display` | Jersey 25 | Headings, big numbers |
| `--font-sans` | IBM Plex Sans 400–700 | Body, 1.0625rem / 1.65 |
| `--font-mono` | IBM Plex Mono 400/600/700 | Labels, buttons, code, metadata |

Labels are uppercase mono at 0.75rem with 0.08em tracking and a 7px square before them. Article `h2`s carry the accent `//` prefix.

## 3. Backgrounds and surfaces

| Token | Light | Dark |
|---|---|---|
| `--bg-canvas` | `#f5f0e8` | `#0e1012` |
| `--bg-surface` | `#fffdf8` | `#16181c` |
| `--bg-subtle` | `#e8e1d7` | `#202328` |
| `--ink` / `--ink-2` / `--ink-3` | `#17151a` / `#524e48` / `#55514b` | `#f0eeea` / `#a5a199` / `#9e988f` |

## 4. Borders and shadows

1px solid `--line` (`#17151a` / `#2b2f36`), `--line-soft` inside cards. Radius is **0** everywhere. Shadows are hard, with no blur: 2px, 3px and 4px offsets in `--line` (light) or black (dark).

## 5. Spacing

`--gutter: clamp(1.25rem, 4vw, 4.5rem)`, 1600px maximum width, 44rem reading measure, 62px header. Motion uses `--ease` (140ms) and `--ease-out` (220–650ms), all switched off for `prefers-reduced-motion`.

## 6. Buttons

44px minimum height, mono uppercase, 1px border, hard shadow. Hover moves up and left 1px as the shadow grows; pressing moves down into it. `.btn-primary` is accent, `.btn-sm` is 36px, `.icon-btn` is a 36px square.

## 7. Cards

`.card` is surface + border + 3px shadow. `.card-lift` adds the hover movement and is used only when the whole card is a link.

## 8. Breakpoints

The main site uses 1080, 900, 760/720, 640 and 380px. This app adds one behaviour of its own: the left rail becomes a drawer below 1000px.

## 9. Reused or adapted

| From | What |
|---|---|
| Main site | Header (wordmark, nav, theme button), mobile drawer, footer, buttons, cards, tags, labels, stats, article layout, contents list, prose, code blocks, SVG diagram classes |
| Salesforce | Left rail with overall progress, week trail, collapsible weeks, task rows with kind labels, quiz options, backup and restore |

## 10. Unavoidable differences

- **Header links to the main site are plain links**, not client navigation, because they cross from one Next.js app to another.
- **No globe, scroll canvas or intro loader.** They belong to the home page. Here they'd compete with reading, and they'd add three.js to every chapter.
- **Phases aren't colour-coded** as in Salesforce. The main palette has two signal colours, and both already mean something (accent = now, green = done).
- **The theme toggle and `theme` storage key are shared**, so this is a difference only in code, not in behaviour.
