/** Looks at the output of `npm run build`, if there is one: every page must be a static file. */
import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { getRoadmaps } from "../src/lib/content.ts";

const file = ".next/prerender-manifest.json";

test("every page, sitemap and index is prerendered", { skip: !fs.existsSync(file) && "no build yet" }, () => {
  const routes = Object.keys(JSON.parse(fs.readFileSync(file, "utf8")).routes);
  for (const r of getRoadmaps()) {
    const want = ["", "/timeline", "/chapters", "/videos", "/projects", "/interview", "/resources", "/progress", "/search", "/search.json", "/sitemap-pages", "/llms.txt", "/llms-full.txt",
      ...r.chapters.map((c) => `/chapters/${c.slug}`), ...r.projects.map((p) => `/projects/${p.slug}`), ...r.guides.map((g) => `/guides/${g.slug}`)];
    assert.deepEqual(want.map((p) => r.path + p).filter((p) => !routes.includes(p)), []);
  }
});

test("each roadmap has its share image", () => {
  for (const r of getRoadmaps()) assert.ok(fs.existsSync(`public/${r.slug}/share.png`), r.slug);
});
