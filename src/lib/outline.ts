import { resolveRef, type Roadmap } from "./content.ts";
import type { Outline } from "./progress.ts";

/** The part of a roadmap sent to the browser for progress and recommendations (a few KB). */
export function outlineOf(r: Roadmap): Outline {
  return {
    slug: r.slug, path: r.path, title: r.title, short: r.short, storageKey: r.storageKey,
    phases: r.phases.map((p) => p.title),
    chapters: r.chapters.map((c) => ({
      slug: c.slug, title: c.title, n: c.n, phase: c.phase, requires: c.requires, quiz: c.quiz.map((q) => q.answer),
      related: c.related.map((x) => { const t = resolveRef(x.to, r.slug); return { href: t.href, title: t.title, why: x.why }; }),
    })),
    weeks: r.weeks.map((w) => ({ n: w.n, title: w.title, phase: w.phase, tasks: w.tasks.map(({ key, kind, label, href }) => ({ key, kind, label, href })) })),
    projects: r.projects.map((p) => ({ slug: p.slug, title: p.title, requires: p.requires, steps: p.steps.length })),
    tracks: r.tracks.map((t) => ({ id: t.id, title: t.title, revise: t.revise, start: t.start })),
  };
}
