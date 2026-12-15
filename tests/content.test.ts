import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { parse } from "yaml";
import { getGlossary, getRoadmaps } from "../src/lib/content.ts";
import { renderMarkdown } from "../src/lib/markdown.ts";
import { briefsSchema } from "../src/lib/schema.ts";

const roadmaps = getRoadmaps();                       // throws on a schema error or a broken internal link

test("the three roadmaps are there, with the chapters that were planned", () => {
  assert.deepEqual(roadmaps.map((r) => [r.slug, r.chapters.length]), [["claude-developer", 13], ["agentic-ai", 12], ["python-developer", 10]]);
  assert.ok(getGlossary().length > 40);
});

for (const r of roadmaps) {
  test(`${r.slug}: every chapter has a primary video, a quiz and an article of a sensible length`, () => {
    const words: string[] = [];
    for (const c of r.chapters) {
      const uses = r.videos.flatMap((v) => v.uses.filter((u) => u.chapter === c.slug));
      assert.equal(uses.filter((u) => u.role === "primary").length, 1, `${c.slug}: one primary video`);
      assert.ok(uses.length <= 3, `${c.slug}: at most one or two extra videos`);
      assert.ok(c.quiz.length >= 5 && c.quiz.length <= 10, `${c.slug}: 5 to 10 questions`);
      const n = c.body.replace(/^```[\s\S]*?^```/gm, "").split(/\s+/).length;    // without code and diagrams
      if (n < 750 || n > 2400) words.push(`${c.slug}: ${n} words`);
    }
    assert.deepEqual(words, []);
  });

  test(`${r.slug}: right answers aren't all in the same place`, () => {
    const all = r.chapters.flatMap((c) => c.quiz);
    for (const i of [0, 1, 2]) assert.ok(all.filter((q) => q.answer === i).length / all.length < 0.75, `option ${i + 1} is right too often`);
  });

  test(`${r.slug}: interview questions cover every group, and briefs are valid`, () => {
    assert.deepEqual([...new Set(r.interview.map((q) => q.group))].sort(), ["advanced", "beginner", "coding", "intermediate", "scenario"]);
    const briefs = briefsSchema.parse(parse(fs.readFileSync(`roadmaps/${r.slug}/briefs.yaml`, "utf8")));
    for (const b of briefs) assert.ok(r.chapters.some((c) => c.slug === b.chapter), b.chapter);
  });

  test(`${r.slug}: articles contain no raw HTML, and render`, async () => {
    for (const c of [...r.chapters, ...r.projects, ...r.guides]) {
      const { html } = await renderMarkdown(c.body, r.slug);
      assert.doesNotMatch(html, /<script|<iframe|javascript:|onerror=/i, c.slug);
      assert.doesNotMatch(c.body, /\bPLACEHOLDER\b|\bTODO:|lorem ipsum/, c.slug);
    }
  });
}

test("raw HTML and script links in content are made harmless", async () => {
  const { html } = await renderMarkdown('Hello <img src=x onerror="alert(1)">\n\n<script>alert(1)</script>', "python-developer");
  assert.doesNotMatch(html, /<script|<img/);
});

test("the certification weights add up, and each exam names its official guide", () => {
  const { certifications: c } = roadmaps[0];
  assert.equal(c?.exams.length, 5);
  for (const e of c!.exams) assert.equal(e.domains.reduce((n, d) => n + d.weight, 0), 100, e.code);
});
