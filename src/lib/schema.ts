/**
 * The shape of everything in roadmaps/. Parsed at build time, so a mistake in content
 * fails the build with the file name instead of reaching a reader.
 * How to write each file: docs/CONTENT_GUIDE.md
 */
import { z } from "zod";

const slug = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "use lower-case-with-dashes");
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "use yyyy-mm-dd");
/** "mm:ss" or "h:mm:ss" */
const clock = z.string().regex(/^(\d+:)?\d{1,2}:\d{2}$/, "use m:ss or h:mm:ss");
const level = z.enum(["beginner", "intermediate", "advanced"]);
const text = z.string().min(1);

export const roadmapSchema = z.strictObject({
  order: z.number().int(),
  title: text,
  /** Short name for the rail and breadcrumbs. */
  short: text,
  heading: text,
  description: text,
  lead: text,
  /** localStorage key. Must be unique across roadmaps and never change. */
  storageKey: z.string().regex(/^roadmap_[a-z_]+_progress$/),
  difficulty: text,
  weeksNote: text,
  hours: text,
  audience: z.array(text).min(3),
  prerequisites: z.array(text).min(1),
  skills: z.array(text).min(6),
  builds: z.array(z.strictObject({ title: text, text })).min(3),
  /** The little terminal in the hero. */
  session: z.strictObject({ file: text, lines: z.array(z.strictObject({ t: z.enum(["in", "out", "note"]), s: z.string() })).min(4) }),
  tracks: z.array(z.strictObject({
    id: z.enum(["beginner", "developer", "certification", "integration"]),
    title: text, text,
    /** Chapters this learner can treat as revision. */
    revise: z.array(slug).default([]),
    start: slug,
  })).min(2),
  phases: z.array(z.strictObject({ title: text, text })).min(2),
  weeks: z.array(z.strictObject({
    /** Names the free-text tasks in a learner's saved progress. Give one when weeks are inserted or reordered, and never change it. */
    id: slug.optional(),
    title: text,
    phase: z.number().int().min(1),
    hours: text,
    topics: z.array(text).min(2),
    objectives: z.array(text).min(2),
    chapters: z.array(slug).min(1),
    /** "read:slug", "do:slug", "quiz:slug", "watch:videoId", "project:slug", or free text. */
    tasks: z.array(text).min(2),
    done: text,
  })).min(4),
  guides: z.array(slug).default([]),
  checked: day,
});

export const chapterSchema = z.strictObject({
  title: text,
  article: text,
  description: z.string().min(50).max(170),
  phase: z.number().int().min(1),
  level,
  minutes: z.number().int().min(20),
  requires: z.array(slug).default([]),
  /** Why it comes here in the order. */
  why: text,
  objectives: z.array(text).min(3),
  outcome: text,
  topics: z.array(text).min(3),
  related: z.array(z.strictObject({ to: text, why: text })).default([]),
  /** Versions the code was written against. */
  versions: text.optional(),
  checked: day,
  exercise: z.strictObject({
    title: text,
    goal: text,
    steps: z.array(text).min(2),
    expected: text,
    hints: z.array(text).default([]),
    checklist: z.array(text).min(2),
    challenge: text.optional(),
  }),
});

export const quizSchema = z.array(z.strictObject({
  q: text,
  kind: z.enum(["concept", "scenario", "code", "output"]),
  code: text.optional(),
  lang: text.default("python"),
  /** [option, why it is right or wrong] */
  options: z.array(z.tuple([text, text])).min(3).max(5),
  answer: z.number().int().min(0),
}).refine((q) => q.answer < q.options.length, "answer is out of range")).min(5).max(10);

const use = z.strictObject({ chapter: slug, role: z.enum(["primary", "deeper"]), start: clock.optional(), end: clock.optional(), note: text });
export const videosSchema = z.array(z.strictObject({
  /** YouTube id. */
  id: z.string().regex(/^[\w-]{11}$/),
  title: text,
  creator: text,
  seconds: z.number().int().positive(),
  published: day,
  level,
  language: text.default("English"),
  why: text,
  /** Anything a learner should know first, such as an old API. */
  caution: text.optional(),
  uses: z.array(use).min(1),
  checked: day,
}));

export const resourcesSchema = z.array(z.strictObject({
  title: text,
  publisher: text,
  url: z.url(),
  kind: z.enum(["docs", "course", "spec", "repo", "article", "tool"]),
  level,
  free: z.boolean().optional(),
  note: text,
  chapters: z.array(slug).min(1),
  checked: day,
}));

export const projectSchema = z.strictObject({
  title: text,
  description: z.string().min(40).max(200),
  problem: text,
  usecase: text,
  level,
  hours: text,
  requires: z.array(slug).min(1),
  stack: z.array(text).min(2),
  requirements: z.array(text).min(4),
  steps: z.array(z.strictObject({ title: text, text })).min(4),
  result: text,
  tests: z.array(text).min(3),
  challenges: z.array(z.tuple([text, text])).min(2),
  extensions: z.array(text).min(2),
  /** Lines for the README's "Run it" section. */
  run: z.array(text).min(1),
});

export const interviewSchema = z.array(z.strictObject({
  q: text,
  group: z.enum(["beginner", "intermediate", "advanced", "scenario", "coding"]),
  answer: text,
  why: text,
  code: text.optional(),
  lang: text.default("python"),
  follow: text,
  chapter: slug,
}));

export const certificationsSchema = z.strictObject({
  intro: text,
  /** Who runs the exams, for the “independent material” note. */
  by: text,
  /** Meta description of the page. */
  description: z.string().min(50).max(170),
  eligibility: z.array(text).min(2),
  sources: z.array(z.strictObject({ title: text, url: z.url() })).min(1),
  checked: day,
  exams: z.array(z.strictObject({
    id: slug, name: text, code: text, role: text,
    status: text, price: text, format: text, guide: z.url(), register: z.url(),
    who: text,
    prerequisites: text,
    objectives: z.array(text).min(3),
    domains: z.array(z.strictObject({ name: text, weight: z.number().positive(), chapters: z.array(slug), note: text })).min(4),
    videos: z.array(z.string().regex(/^[\w-]{11}$/)).default([]),
    practice: z.array(text).min(3),
    checks: z.array(z.strictObject({ q: text, a: text })).min(3),
    revision: z.array(text).min(4),
  }).refine((e) => e.domains.reduce((n, d) => n + d.weight, 0) === 100, "domain weights must add up to 100")),
  /** Exams worth knowing about that this page doesn't prepare for in detail. */
  others: z.array(z.strictObject({ name: text, who: text, facts: text, url: z.url() })).default([]),
});

export const briefsSchema = z.array(z.strictObject({
  title: text, chapter: slug, minutes: text, objective: text, requires: text,
  outline: z.array(text).min(3), screen: z.array(text).min(2), demo: text, explain: text,
  timestamps: z.array(text).min(3), output: text, gap: text,
}));

export const glossarySchema = z.array(z.strictObject({ term: text, text, see: text.optional() }));

export const guideSchema = z.strictObject({ title: text, description: text, checked: day });

export type RoadmapMeta = z.infer<typeof roadmapSchema>;
export type ChapterMeta = z.infer<typeof chapterSchema>;
export type QuizQuestion = z.infer<typeof quizSchema>[number];
export type Video = z.infer<typeof videosSchema>[number];
export type Resource = z.infer<typeof resourcesSchema>[number];
export type ProjectMeta = z.infer<typeof projectSchema>;
export type InterviewQuestion = z.infer<typeof interviewSchema>[number];
export type Certifications = z.infer<typeof certificationsSchema>;
export type Level = z.infer<typeof level>;
