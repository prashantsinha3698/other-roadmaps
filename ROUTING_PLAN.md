# Routing plan

The main site's half of this is in the `prashantsinha-dev` repository: `next.config.ts` and `src/content/roadmaps.ts`.

## How routing worked before this app (checked 15 December 2026)

- `prashantsinha.dev` belongs to the main site's Vercel project (`prashantsinha-dev`).
- That app's `next.config.ts` has the only routing rules. There is no separate proxy project, no `vercel.json` rewrites, no middleware and no catch-all.
- `/roadmaps/salesforce` and `/roadmaps/salesforce/:path*` are external rewrites to `SALESFORCE_ROADMAP_ORIGIN`, an environment variable holding that project's deployment URL. If it's unset, the path redirects to `/roadmaps`.
- `/roadmaps` itself is a page in the main site.
- `/roadmaps/python-developer` and the other two new paths returned 404, so nothing was displaced.
- `https://prashantsinha.dev` currently answers with a 308 to `https://www.prashantsinha.dev`, while the main site's canonical URLs and sitemaps use the bare domain. This app follows the same setting (`NEXT_PUBLIC_SITE_URL`, default `https://prashantsinha.dev`). Worth fixing in Vercel → Domains, whichever way round.

## Approach: extend the existing rewrites

The main site already proxies one roadmap this way, so the new app uses the same mechanism (what Next.js calls Multi-Zones). Vercel Microfrontends would add a second routing system for no benefit here.

| Public path | Goes to |
|---|---|
| `/roadmaps/salesforce`, `/roadmaps/salesforce/*` | Salesforce deployment (unchanged, and listed first) |
| `/roadmaps/claude-developer`, `/*` | Other Roadmaps |
| `/roadmaps/agentic-ai`, `/*` | Other Roadmaps |
| `/roadmaps/python-developer`, `/*` | Other Roadmaps |
| `/roadmaps/_next/*` | Other Roadmaps (its scripts, styles, fonts) |
| everything else | Main site, unchanged |

Because this app uses `basePath: "/roadmaps"`, paths are the same on both sides of the proxy. Public files (share images) live in `public/<roadmap>/`, so they are covered by the same rules.

## What changed in the main site

1. `src/content/roadmaps.ts` lists all four roadmaps, and says which app serves each. The cards, rewrites, sitemap, `robots.txt` and `llms.txt` come from that list.
2. `next.config.ts` reads `OTHER_ROADMAPS_ORIGIN` next to `SALESFORCE_ROADMAP_ORIGIN`, and adds the rewrites above after the Salesforce ones.
3. Without the variable, the three new paths redirect to `/roadmaps`, the same fallback Salesforce has.
4. The `/roadmaps` page shows all four.

## Going live

The order matters: the main site's cards lead nowhere until this app is deployed and the variable is set.

1. Push this repository to GitHub and import it in Vercel as `other-roadmaps`. No environment variables are required. **Do not** add `prashantsinha.dev` to it.
2. Copy its **production** domain (like `https://other-roadmaps.vercel.app`), not a preview URL: those are tied to one deployment and are usually behind Vercel login.
3. In the `prashantsinha-dev` project, set `OTHER_ROADMAPS_ORIGIN` to it for Production and Preview.
4. Push the main site's change on a branch, and go through the checklist on its preview deployment.
5. Merge to `main`.

DNS needs no change: the new app is only reached through the main site.

Rollback: in Vercel, promote the main site's previous deployment. To switch off only these three paths, remove the variable and redeploy.

## Checklist for the preview

- [ ] Each of the three landing pages, opened directly
- [ ] A chapter page, opened directly and refreshed
- [ ] Chapter → next chapter → browser back
- [ ] Network tab: scripts and fonts load from `/roadmaps/_next/…` with 200
- [ ] Page source: canonical is `https://prashantsinha.dev/roadmaps/…`
- [ ] `/roadmaps` shows four cards, and `/roadmaps/salesforce` looks exactly as before
- [ ] On the live site: a Salesforce tick made before the change is still there after it
