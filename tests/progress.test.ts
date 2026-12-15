import assert from "node:assert/strict";
import { test } from "node:test";
import { getRoadmaps } from "../src/lib/content.ts";
import { outlineOf } from "../src/lib/outline.ts";
import { chapterDone, currentWeek, decodeBackup, emptyProgress, encodeBackup, mergeProgress, nextSteps, overall, parseProgress, quizScore, type Progress } from "../src/lib/progress.ts";

const roadmaps = getRoadmaps();
const outlines = roadmaps.map(outlineOf);
const o = outlines[0];
const finish = (p: Progress, slug: string, t = 1) => { for (const k of ["ch", "ex", "qz"]) p.done[`${k}:${slug}`] = t; return p; };

test("each roadmap has its own storage key, and none belongs to the Salesforce roadmap", () => {
  const keys = roadmaps.map((r) => r.storageKey);
  assert.deepEqual(keys, ["roadmap_claude_progress", "roadmap_agentic_ai_progress", "roadmap_python_progress"]);
  for (const k of keys) assert.ok(!k.startsWith("sf-mastery-roadmap"));
});

test("progress goes from 0 to 100, and the current week moves on", () => {
  for (const x of outlines) {
    const p = emptyProgress();
    assert.equal(overall(p, x).pct, 0);
    assert.equal(currentWeek(p, x)?.n, 1);
    for (const t of x.weeks[0].tasks) p.done[t.key] = 1;
    assert.equal(currentWeek(p, x)?.n, 2);
    for (const t of x.weeks.flatMap((w) => w.tasks)) p.done[t.key] = 1;
    assert.equal(overall(p, x).pct, 100);
    assert.equal(currentWeek(p, x), undefined);
  }
});

test("a chapter is done with article, exercise and quiz", () => {
  const p = emptyProgress(), slug = o.chapters[0].slug;
  p.done[`ch:${slug}`] = p.done[`ex:${slug}`] = 1;
  assert.equal(chapterDone(p, slug), false);
  assert.equal(chapterDone(finish(p, slug), slug), true);
});

test("the next step is the first chapter, and then one whose requirements are met", () => {
  assert.equal(nextSteps(emptyProgress(), o)[0].href, `${o.path}/chapters/${o.chapters[0].slug}`);
  for (const x of outlines) {
    const p = emptyProgress();
    for (let i = 0; i < x.chapters.length; i++) {
      const next = nextSteps(p, x).find((s) => s.kind === "next");
      const c = x.chapters.find((y) => next?.href === `${x.path}/chapters/${y.slug}`);
      assert.ok(c, `${x.slug}: a next chapter after ${i}`);
      assert.ok(c.requires.every((r) => chapterDone(p, r)));
      finish(p, c.slug, i + 1);
    }
    assert.ok(!nextSteps(p, x).some((s) => s.kind === "next"));
  }
});

test("a gap below a started chapter comes first", () => {
  const c = o.chapters.find((x) => x.requires.length)!;
  const p = emptyProgress();
  p.done[`ch:${c.slug}`] = 1;
  assert.equal(nextSteps(p, o)[0].kind, "prerequisite");
});

test("a weak quiz is suggested for revision", () => {
  const c = o.chapters[0], p = finish(emptyProgress(), c.slug);
  p.quiz[c.slug] = c.quiz.map((right) => (right + 1) % 3);
  assert.deepEqual(quizScore(p.quiz[c.slug], c.quiz), { answered: c.quiz.length, right: 0, total: c.quiz.length });
  assert.ok(nextSteps(p, o).some((s) => s.kind === "revise"));
});

test("a backup can be restored, and only in its own roadmap", () => {
  const p = finish(emptyProgress(), "x");
  p.marks["m"] = { title: "Café ✓", href: "/agentic-ai/chapters/tool-calling#summary", kind: "Section", t: 5 };
  const code = encodeBackup(p, "agentic-ai");
  assert.deepEqual(decodeBackup(` ${code}\n`, "agentic-ai"), { ok: true, progress: p });
  assert.match((decodeBackup(code, "python-developer") as { error: string }).error, /different roadmap/);
  assert.match((decodeBackup("SFR1.abc", "agentic-ai") as { error: string }).error, /Salesforce/);
  for (const bad of ["", "hello", "PSR1.%%%", "{}", "[1]"]) assert.equal(decodeBackup(bad, "agentic-ai").ok, false);
});

test("damaged or hostile storage is cleaned", () => {
  assert.deepEqual(parseProgress("x"), emptyProgress());
  const p = parseProgress({ done: { "ch:a": 1, "bad key": 1, "ch:b": "no" }, quiz: { a: [1, "x"] }, steps: { a: [1, 1, -2, 99] },
    marks: { a: { title: "t", href: "https://evil.example", kind: "x" }, b: { title: "t", href: "javascript:alert(1)", kind: "x" }, c: { title: "t", href: "//evil.example", kind: "x" } }, last: { href: "//evil.example", title: "t", slug: "s" } });
  assert.deepEqual(p, { ...emptyProgress(), done: { "ch:a": 1 }, quiz: { a: [1, null] }, steps: { a: [1] } });
});

test("merging two devices loses nothing", () => {
  const a = finish(emptyProgress(), "a"), b = finish(emptyProgress(), "b");
  a.quiz.q = [1, null]; b.quiz.q = [1, 2]; a.steps.s = [0]; b.steps.s = [2];
  const m = mergeProgress(a, b);
  assert.ok(chapterDone(m, "a") && chapterDone(m, "b"));
  assert.deepEqual([m.quiz.q, m.steps.s], [[1, 2], [0, 2]]);
});
