/** Loads and cross-checks roadmaps/. Server and build only. */
import fs from "node:fs";
import path from "node:path";
import { parse } from "yaml";
import type { z } from "zod";
import * as S from "./schema.ts";
import type { TaskKind } from "./tasks.ts";

const ROOT = path.join(process.cwd(), "roadmaps");

export type Chapter = S.ChapterMeta & { slug: string; n: number; body: string; quiz: S.QuizQuestion[]; weeks: number[] };
export type Project = S.ProjectMeta & { slug: string; n: number; body: string };
export type Guide = z.infer<typeof S.guideSchema> & { slug: string; body: string };
export type Task = { key: string; kind: TaskKind; label: string; href?: string; note?: string; minutes?: number };
export type Week = Omit<S.RoadmapMeta["weeks"][number], "tasks"> & { n: number; tasks: Task[] };
export type Roadmap = Omit<S.RoadmapMeta, "weeks" | "guides"> & {
  slug: string;
  path: string;
  weeks: Week[];
  chapters: Chapter[];
  projects: Project[];
  videos: S.Video[];
  resources: S.Resource[];
  interview: S.InterviewQuestion[];
  certifications?: S.Certifications;
  guides: Guide[];
};

function check<T extends z.ZodType>(schema: T, data: unknown, file: string): z.infer<T> {
  const r = schema.safeParse(data);
  if (r.success) return r.data;
  const lines = r.error.issues.slice(0, 8).map((i) => `  ${i.path.join(".") || "(root)"}: ${i.message}`);
  throw new Error(`${path.relative(process.cwd(), file)} is not valid\n${lines.join("\n")}`);
}

function yamlFile<T extends z.ZodType>(schema: T, file: string): z.infer<T> {
  return check(schema, parse(fs.readFileSync(file, "utf8")), file);
}

function markdownFile<T extends z.ZodType>(schema: T, file: string): { meta: z.infer<T>; body: string } {
  const m = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(fs.readFileSync(file, "utf8"));
  if (!m) throw new Error(`${file}: missing front matter`);
  return { meta: check(schema, parse(m[1]), file), body: m[2].trim() };
}

/**
 * Puts quiz options in a fixed but mixed order, so authors can write the right answer
 * wherever they like. Same file in, same order out: saved answers stay valid.
 */
function mix(q: S.QuizQuestion): S.QuizQuestion {
  let h = 2166136261;
  for (const c of q.q + q.options[0][0]) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  const order = q.options.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0;
    const j = h % (i + 1);
    [order[i], order[j]] = [order[j], order[i]];
  }
  return { ...q, options: order.map((i) => q.options[i]), answer: order.indexOf(q.answer) };
}

/** "03-tool-use.md" -> [{ slug: "tool-use", file }], in file-name order. */
function numbered(dir: string) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((f) => /^\d\d-.+\.md$/.test(f)).sort()
    .map((f) => ({ slug: f.slice(3, -3), file: path.join(dir, f) }));
}

function load(slug: string): Roadmap {
  const dir = path.join(ROOT, slug);
  const at = `/${slug}`;
  const { weeks: rawWeeks, guides: guideSlugs, ...meta } = yamlFile(S.roadmapSchema, path.join(dir, "roadmap.yaml"));
  const videos = yamlFile(S.videosSchema, path.join(dir, "videos.yaml"));
  const fail = (msg: string) => { throw new Error(`roadmaps/${slug}: ${msg}`); };

  const chapters: Chapter[] = numbered(path.join(dir, "chapters")).map(({ slug: s, file }, i) => {
    const { meta: m, body } = markdownFile(S.chapterSchema, file);
    const quiz = yamlFile(S.quizSchema, path.join(dir, "quizzes", `${s}.yaml`)).map(mix);
    const weeks = rawWeeks.flatMap((w, j) => (w.chapters.includes(s) ? [j + 1] : []));
    return { ...m, slug: s, n: i + 1, body, quiz, weeks };
  });
  const projects: Project[] = numbered(path.join(dir, "projects")).map(({ slug: s, file }, i) => {
    const { meta: m, body } = markdownFile(S.projectSchema, file);
    return { ...m, slug: s, n: i + 1, body };
  });
  const chapter = (s: string, where: string) => chapters.find((c) => c.slug === s) ?? fail(`${where} points to an unknown chapter "${s}"`);

  const weeks: Week[] = rawWeeks.map((w, i) => ({
    ...w,
    n: i + 1,
    tasks: w.tasks.map((t, j): Task => {
      const m = /^(read|do|quiz|watch|project):(\S+)$/.exec(t);
      const where = `week ${i + 1}`;
      if (!m) return { key: `wk:${w.id ?? i + 1}:${j}`, kind: "task", label: t };
      const [, kind, ref] = m;
      if (kind === "watch") {
        const v = videos.find((x) => x.id === ref) ?? fail(`${where} points to an unknown video "${ref}"`);
        const use = v.uses.find((u) => w.chapters.includes(u.chapter)) ?? v.uses[0];
        return { key: `vid:${ref}`, kind: "watch", label: v.title, href: `${at}/chapters/${use.chapter}#watch`, note: [v.creator, use.start && `${use.start}${use.end ? ` to ${use.end}` : " onwards"}`].filter(Boolean).join(" · ") };
      }
      if (kind === "project") {
        const p = projects.find((x) => x.slug === ref) ?? fail(`${where} points to an unknown project "${ref}"`);
        return { key: `pj:${ref}`, kind: "project", label: p.title, href: `${at}/projects/${ref}`, note: p.hours };
      }
      const c = chapter(ref, where)!;
      const href = `${at}/chapters/${ref}`;
      if (kind === "read") return { key: `ch:${ref}`, kind: "read", label: `Chapter ${c.n}: ${c.title}`, href, note: c.article };
      if (kind === "do") return { key: `ex:${ref}`, kind: "do", label: c.exercise.title, href: `${href}#exercise`, note: `Exercise for chapter ${c.n}` };
      return { key: `qz:${ref}`, kind: "quiz", label: `Chapter ${c.n} quiz`, href: `${href}#quiz`, note: `${c.quiz.length} questions` };
    }),
  }));

  const opt = (f: string) => { const p = path.join(dir, f); return fs.existsSync(p) ? p : undefined; };
  const certFile = opt("certifications.yaml");
  const roadmap: Roadmap = {
    ...meta, slug, path: at, weeks, chapters, projects, videos,
    resources: yamlFile(S.resourcesSchema, path.join(dir, "resources.yaml")),
    interview: yamlFile(S.interviewSchema, path.join(dir, "interview.yaml")),
    certifications: certFile ? yamlFile(S.certificationsSchema, certFile) : undefined,
    guides: guideSlugs.map((g) => { const { meta: m, body } = markdownFile(S.guideSchema, path.join(dir, "guides", `${g}.md`)); return { ...m, slug: g, body }; }),
  };

  // Cross-checks: every reference resolves, and nothing is left out of the timeline.
  const keys = weeks.flatMap((w) => w.tasks.map((t) => t.key));
  const twice = keys.find((k, i) => keys.indexOf(k) !== i);
  if (twice) fail(`"${twice}" is a task in two weeks`);
  const ids = rawWeeks.flatMap((w) => w.id ?? []);
  if (new Set(ids).size !== ids.length) fail("two weeks have the same id");
  for (const c of chapters) {
    c.requires.forEach((r) => { if (chapter(r, c.slug)!.n >= c.n) fail(`${c.slug} requires a later chapter (${r})`); });
    if (c.phase > meta.phases.length) fail(`${c.slug}: no phase ${c.phase}`);
    for (const p of ["ch", "ex", "qz"]) if (!keys.includes(`${p}:${c.slug}`)) fail(`no week has the task ${p}:${c.slug}`);
  }
  for (const p of projects) {
    p.requires.forEach((r) => chapter(r, `project ${p.slug}`));
    if (!keys.includes(`pj:${p.slug}`)) fail(`no week has project ${p.slug}`);
  }
  weeks.forEach((w) => { w.chapters.forEach((c) => chapter(c, `week ${w.n}`)); if (w.phase > meta.phases.length) fail(`week ${w.n}: no phase ${w.phase}`); });
  videos.forEach((v) => v.uses.forEach((u) => chapter(u.chapter, `video ${v.id}`)));
  roadmap.resources.forEach((r) => r.chapters.forEach((c) => chapter(c, r.title)));
  roadmap.interview.forEach((q) => chapter(q.chapter, "interview"));
  meta.tracks.forEach((t) => [...t.revise, t.start].forEach((c) => chapter(c, `track ${t.id}`)));
  roadmap.certifications?.exams.forEach((e) => {
    e.domains.forEach((d) => d.chapters.forEach((c) => chapter(c, e.code)));
    e.videos.forEach((v) => { if (!videos.some((x) => x.id === v)) fail(`${e.code}: unknown video ${v}`); });
  });
  return roadmap;
}

let cache: Roadmap[] | undefined;

/** Every roadmap, in display order. A folder counts once it has a roadmap.yaml. */
export function getRoadmaps(): Roadmap[] {
  if (cache && process.env.NODE_ENV === "production") return cache;
  const list = fs.readdirSync(ROOT, { withFileTypes: true })
    .filter((d) => d.isDirectory() && fs.existsSync(path.join(ROOT, d.name, "roadmap.yaml")))
    .map((d) => load(d.name))
    .sort((a, b) => a.order - b.order);
  const storage = list.map((r) => r.storageKey);
  if (new Set(storage).size !== storage.length) throw new Error("Two roadmaps share a storageKey");
  list.forEach((r) => r.chapters.forEach((c) => c.related.forEach((x) => resolveRef(x.to, r.slug, list))));
  return (cache = list);
}

export const getRoadmap = (slug: string) => getRoadmaps().find((r) => r.slug === slug);

export function getGlossary() {
  return yamlFile(S.glossarySchema, path.join(ROOT, "glossary.yaml")).sort((a, b) => a.term.localeCompare(b.term));
}

/**
 * Internal links in content: "chapter:mcp", "project:x", "guide:x", optionally with a roadmap,
 * "chapter:agentic-ai/mcp-fundamentals". Throws if the target doesn't exist.
 */
export function resolveRef(ref: string, from: string, list = getRoadmaps()): { href: string; title: string; roadmap: Roadmap; external: boolean } {
  const m = /^(chapter|project|guide):(?:([a-z0-9-]+)\/)?([a-z0-9-]+)(#[\w-]+)?$/.exec(ref);
  const roadmap = m && list.find((r) => r.slug === (m[2] ?? from));
  if (!m || !roadmap) throw new Error(`Bad internal link "${ref}" in ${from}`);
  const dir = { chapter: "chapters", project: "projects", guide: "guides" }[m[1] as "chapter" | "project" | "guide"];
  const item = (roadmap[dir as "chapters"] as { slug: string; title: string }[]).find((x) => x.slug === m[3]);
  if (!item) throw new Error(`Bad internal link "${ref}" in ${from}: not found`);
  return { href: `${roadmap.path}/${dir}/${m[3]}${m[4] ?? ""}`, title: item.title, roadmap, external: roadmap.slug !== from };
}
