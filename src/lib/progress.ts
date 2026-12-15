/**
 * Progress rules, with no React and no browser APIs so they can be unit tested.
 * State is one JSON object per roadmap in localStorage, under the roadmap's storageKey.
 */
import type { TaskKind } from "./tasks.ts";

export type Mark = { title: string; href: string; kind: string; t: number };
export type Progress = {
  v: 1;
  /** Finished tasks: key -> when (ms). Keys: ch: ex: qz: vid: pj: wk: */
  done: Record<string, number>;
  /** Project steps: "slug" -> indexes ticked. */
  steps: Record<string, number[]>;
  /** Chapter -> the option chosen per question (null = not answered). */
  quiz: Record<string, (number | null)[]>;
  marks: Record<string, Mark>;
  last?: { href: string; title: string; slug: string; t: number };
  track?: string;
};

/** The slice of a roadmap the browser needs. Built on the server by outline.ts. */
export type Outline = {
  slug: string; path: string; title: string; short: string; storageKey: string;
  phases: string[];
  chapters: { slug: string; title: string; n: number; phase: number; requires: string[]; quiz: number[]; related: { href: string; title: string; why: string }[] }[];
  weeks: { n: number; title: string; phase: number; tasks: { key: string; kind: TaskKind; label: string; href?: string }[] }[];
  projects: { slug: string; title: string; requires: string[]; steps: number }[];
  tracks: { id: string; title: string; revise: string[]; start: string }[];
};

export const emptyProgress = (): Progress => ({ v: 1, done: {}, steps: {}, quiz: {}, marks: {} });

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);

/** Accepts anything (storage and backups can be edited by hand) and keeps only what is well formed. */
export function parseProgress(raw: unknown): Progress {
  const p = emptyProgress();
  if (!isObj(raw)) return p;
  if (isObj(raw.done)) for (const [k, t] of Object.entries(raw.done)) if (/^(ch|ex|qz|vid|pj|wk):[\w:-]+$/.test(k) && typeof t === "number") p.done[k] = t;
  if (isObj(raw.steps)) for (const [k, a] of Object.entries(raw.steps)) if (/^[\w-]+$/.test(k) && Array.isArray(a)) p.steps[k] = [...new Set(a.filter((n): n is number => Number.isInteger(n) && n >= 0 && n < 50))];
  if (isObj(raw.quiz)) for (const [k, a] of Object.entries(raw.quiz)) if (/^[\w-]+$/.test(k) && Array.isArray(a)) p.quiz[k] = a.slice(0, 20).map((n) => (Number.isInteger(n) ? n : null));
  if (isObj(raw.marks)) for (const [k, m] of Object.entries(raw.marks)) {
    // Only same-site paths: a backup must not be able to plant a link elsewhere.
    if (isObj(m) && typeof m.title === "string" && typeof m.href === "string" && /^(\/[\w#/-]+|https:\/\/www\.youtube\.com\/watch\?v=[\w-]{11}(&t=\d+s)?)$/.test(m.href) && typeof m.kind === "string") p.marks[k] = { title: m.title.slice(0, 200), href: m.href, kind: m.kind.slice(0, 20), t: Number(m.t) || 0 };
  }
  if (isObj(raw.last) && typeof raw.last.href === "string" && /^\/[\w#/-]+$/.test(raw.last.href) && typeof raw.last.title === "string" && typeof raw.last.slug === "string") p.last = { href: raw.last.href, title: raw.last.title.slice(0, 200), slug: raw.last.slug, t: Number(raw.last.t) || 0 };
  if (typeof raw.track === "string") p.track = raw.track.slice(0, 30);
  return p;
}

export const quizScore = (answers: (number | null)[] | undefined, key: number[]) => {
  const given = answers ?? [];
  return { answered: key.filter((_, i) => given[i] != null).length, right: key.filter((a, i) => given[i] === a).length, total: key.length };
};

/** A chapter is finished when its article, exercise and quiz are. Videos are optional. */
export const chapterParts = (p: Progress, slug: string) => ["ch", "ex", "qz"].map((k) => Boolean(p.done[`${k}:${slug}`]));
export const chapterDone = (p: Progress, slug: string) => chapterParts(p, slug).every(Boolean);

const ratio = (done: number, total: number) => ({ done, total, pct: total ? Math.floor((done / total) * 100) : 0 });
export const weekProgress = (p: Progress, w: Outline["weeks"][number]) => ratio(w.tasks.filter((t) => p.done[t.key]).length, w.tasks.length);
export const overall = (p: Progress, o: Outline) => { const all = o.weeks.flatMap((w) => w.tasks); return ratio(all.filter((t) => p.done[t.key]).length, all.length); };
export const phaseProgress = (p: Progress, o: Outline, phase: number) => { const all = o.weeks.filter((w) => w.phase === phase).flatMap((w) => w.tasks); return ratio(all.filter((t) => p.done[t.key]).length, all.length); };
/** First week with something left; undefined when everything is done. */
export const currentWeek = (p: Progress, o: Outline) => o.weeks.find((w) => w.tasks.some((t) => !p.done[t.key]));

export type Next = { kind: "prerequisite" | "next" | "project" | "revise" | "related" | "interview"; title: string; why: string; href: string };

/** "What should I learn next?" Same progress in, same answer out. */
export function nextSteps(p: Progress, o: Outline): Next[] {
  const out: Next[] = [];
  const chap = (slug: string) => `${o.path}/chapters/${slug}`;
  const revise = new Set(o.tracks.find((t) => t.id === p.track)?.revise ?? []);
  const known = (slug: string) => chapterDone(p, slug) || revise.has(slug);
  const started = (slug: string) => chapterParts(p, slug).some(Boolean) || p.last?.slug === slug;

  // 1. A gap under something already started.
  const open = o.chapters.filter((c) => started(c.slug) && !chapterDone(p, c.slug));
  const gap = open.flatMap((c) => c.requires.filter((r) => !known(r)).map((r) => ({ c, r })))[0];
  if (gap) {
    const r = o.chapters.find((c) => c.slug === gap.r)!;
    out.push({ kind: "prerequisite", title: r.title, why: `“${gap.c.title}” builds on this, and you haven't finished it.`, href: chap(r.slug) });
  }
  // 2. The next thing on the timeline.
  const next = open.find((c) => c.slug !== gap?.r) ?? o.chapters.find((c) => !known(c.slug) && c.slug !== gap?.r && c.requires.every(known));
  if (next) {
    const [read, ex] = chapterParts(p, next.slug);
    const part = !read ? "" : !ex ? "#exercise" : "#quiz";
    out.push({ kind: "next", title: next.title, why: part === "#exercise" ? "You've read it. The exercise is next." : part === "#quiz" ? "Only the quiz is left." : started(next.slug) ? "You've started this one." : next.requires.length ? "You have everything it builds on." : "A good place to start: it needs nothing before it.", href: chap(next.slug) + part });
  }
  // 3. A project that is now within reach.
  const project = o.projects.find((x) => !p.done[`pj:${x.slug}`] && x.requires.every((r) => chapterDone(p, r)));
  if (project) {
    const n = p.steps[project.slug]?.length ?? 0;
    out.push({ kind: "project", title: project.title, why: n ? `${n} of ${project.steps} steps done.` : "You've finished every chapter it uses.", href: `${o.path}/projects/${project.slug}` });
  }
  // 4. The weakest quiz under 80%.
  const weak = o.chapters.filter((c) => p.done[`qz:${c.slug}`]).map((c) => ({ c, s: quizScore(p.quiz[c.slug], c.quiz) })).filter(({ s }) => s.right / s.total < 0.8).sort((a, b) => a.s.right / a.s.total - b.s.right / b.s.total)[0];
  if (weak) out.push({ kind: "revise", title: weak.c.title, why: `You got ${weak.s.right} of ${weak.s.total} on its quiz. Worth a second read.`, href: chap(weak.c.slug) });
  // 5 and 6. From the chapter finished most recently: somewhere to go deeper, and something to rehearse.
  const recent = o.chapters.filter((c) => chapterDone(p, c.slug)).sort((a, b) => p.done[`qz:${b.slug}`] - p.done[`qz:${a.slug}`])[0];
  if (recent?.related[0]) out.push({ kind: "related", title: recent.related[0].title, why: recent.related[0].why, href: recent.related[0].href });
  if (recent) out.push({ kind: "interview", title: "Practise explaining it", why: `Interview questions on “${recent.title}”.`, href: `${o.path}/interview?chapter=${recent.slug}` });
  return out;
}

/* ---------- Backup ---------- */

const PREFIX = "PSR1.";
export const backupData = (p: Progress, slug: string) => ({ app: "other-roadmaps", v: 1, roadmap: slug, progress: p });

export function encodeBackup(p: Progress, slug: string) {
  const bytes = new TextEncoder().encode(JSON.stringify(backupData(p, slug)));
  return PREFIX + btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join(""));
}

export function decodeBackup(text: string, slug: string): { ok: true; progress: Progress } | { ok: false; error: string } {
  const src = text.trim();
  if (src.startsWith("SFR1.")) return { ok: false, error: "That's a backup from the Salesforce roadmap. Restore it there." };
  try {
    const json = src.startsWith("{") ? src : new TextDecoder().decode(Uint8Array.from(atob(src.replace(/^PSR1\./, "").replace(/\s+/g, "")), (c) => c.charCodeAt(0)));
    const data: unknown = JSON.parse(json);
    if (!isObj(data) || data.app !== "other-roadmaps" || !isObj(data.progress)) throw new Error();
    if (data.roadmap !== slug) return { ok: false, error: `That backup is for a different roadmap (${String(data.roadmap)}).` };
    return { ok: true, progress: parseProgress(data.progress) };
  } catch {
    return { ok: false, error: "That doesn't look like a backup from this site." };
  }
}

/** Union of both; where both have a quiz, the more complete attempt wins. */
export function mergeProgress(a: Progress, b: Progress): Progress {
  const out: Progress = { ...a, done: { ...b.done, ...a.done }, marks: { ...b.marks, ...a.marks }, steps: { ...a.steps }, quiz: { ...a.quiz } };
  for (const [k, s] of Object.entries(b.steps)) out.steps[k] = [...new Set([...(a.steps[k] ?? []), ...s])].sort((x, y) => x - y);
  const n = (q?: (number | null)[]) => (q ?? []).filter((x) => x != null).length;
  for (const [k, q] of Object.entries(b.quiz)) if (n(q) > n(a.quiz[k])) out.quiz[k] = q;
  if ((b.last?.t ?? 0) > (a.last?.t ?? 0)) out.last = b.last;
  out.track = a.track ?? b.track;
  return out;
}
