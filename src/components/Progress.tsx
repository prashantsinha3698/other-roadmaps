"use client";
/** Small pieces that read or change saved progress. */

import { useEffect, useId, type ReactNode } from "react";
import Link from "@/components/Link";
import { ArrowRight, Bookmark, BookmarkCheck, Check, ChevronDown } from "lucide-react";
import { chapterDone, chapterParts, currentWeek, nextSteps, overall, phaseProgress, weekProgress, type Mark } from "@/lib/progress";
import { taskLabels, type TaskKind } from "@/lib/tasks";
import { useRoadmap } from "./RoadmapProvider";

export function TaskCheck({ id, label }: { id: string; label: string }) {
  const { progress, ready, setDone } = useRoadmap();
  return (
    <span className="check">
      <input type="checkbox" checked={ready && Boolean(progress.done[id])} onChange={(e) => setDone(id, e.target.checked)} aria-label={`Done: ${label}`} />
    </span>
  );
}

export function DoneButton({ id, todo, done }: { id: string; todo: string; done: string }) {
  const { progress, ready, setDone } = useRoadmap();
  const on = ready && Boolean(progress.done[id]);
  return (
    <button type="button" className={`btn${on ? " is-on" : " btn-primary"}`} aria-pressed={on} onClick={() => setDone(id, !on)}>
      <Check size={15} aria-hidden="true" /> {on ? done : todo}
    </button>
  );
}

export function BookmarkButton({ id, mark, compact }: { id: string; mark: Omit<Mark, "t">; compact?: boolean }) {
  const { progress, ready, update } = useRoadmap();
  const on = ready && Boolean(progress.marks[id]);
  const toggle = () => update((p) => {
    const marks = { ...p.marks };
    if (marks[id]) delete marks[id]; else marks[id] = { ...mark, t: Date.now() };
    return { ...p, marks };
  });
  const Icon = on ? BookmarkCheck : Bookmark;
  const label = on ? `Remove bookmark: ${mark.title}` : `Bookmark: ${mark.title}`;
  if (compact) return <button type="button" className="icon-btn" aria-pressed={on} aria-label={label} title={on ? "Remove bookmark" : "Bookmark"} onClick={toggle}><Icon size={16} aria-hidden="true" /></button>;
  return <button type="button" className={`btn btn-sm${on ? " is-on" : ""}`} aria-pressed={on} aria-label={label} onClick={toggle}><Icon size={15} aria-hidden="true" /> {on ? "Bookmarked" : "Bookmark"}</button>;
}

/** Remembers the last chapter or project opened. Renders nothing. */
export function Visit({ href, title, slug }: { href: string; title: string; slug: string }) {
  const { update } = useRoadmap();
  useEffect(() => { update((p) => ({ ...p, last: { href, title, slug, t: Date.now() } })); }, [update, href, title, slug]);
  return null;
}

/** "Start" for a new reader, "Continue" for a returning one. */
export function StartButton({ href }: { href: string }) {
  const { progress, ready } = useRoadmap();
  const last = ready ? progress.last : undefined;
  return <Link className="btn btn-primary" href={last?.href ?? href}>{last ? "Continue" : "Start with chapter 1"} <ArrowRight size={15} aria-hidden="true" /></Link>;
}
export function LastVisited() {
  const { progress, ready } = useRoadmap();
  return ready && progress.last ? <p className="mono-sm">You were last on <Link href={progress.last.href}>{progress.last.title}</Link></p> : null;
}

/** The roadmap at a glance: a row per phase, a stop per week. */
export function Trail({ phases }: { phases: { title: string; text: string }[] }) {
  const { outline, progress, ready } = useRoadmap();
  const now = ready ? currentWeek(progress, outline)?.n : 1;
  return (
    <div>
      <ol className="trail">
        {phases.map((ph, i) => {
          const pp = phaseProgress(progress, outline, i + 1);
          return (
            <li key={ph.title}>
              <div className="trail-phase">
                <small>Phase {i + 1}{ready && pp.done > 0 ? ` · ${pp.pct}%` : ""}</small>
                <span className="h3">{ph.title}</span>
              </div>
              <ol className="trail-stops">
                {outline.weeks.filter((w) => w.phase === i + 1).map((w) => {
                  const wp = weekProgress(progress, w);
                  const state = ready && wp.pct === 100 ? "done" : w.n === now ? "now" : "todo";
                  return <li key={w.n}><Link className="stop" data-state={state} href={`${outline.path}/timeline#week-${w.n}`} title={`Week ${w.n}: ${w.title}`} aria-label={`Week ${w.n}: ${w.title}${state === "done" ? ", finished" : state === "now" ? ", up next" : ""}`}>{w.n}</Link></li>;
                })}
              </ol>
            </li>
          );
        })}
      </ol>
      <p className="trail-key"><span><i style={{ background: "var(--accent)" }} />Up next</span><span><i style={{ background: "var(--green)" }} />Finished</span><span>Each square is a week. Pick one to see its tasks.</span></p>
    </div>
  );
}

export function NextUp() {
  const { outline, progress, ready } = useRoadmap();
  const steps = nextSteps(progress, outline);
  const names = { prerequisite: "First, a gap", next: "Next", project: "Project within reach", revise: "Worth revising", related: "Go deeper", interview: "Interview practice" } as const;
  if (!steps.length) return <p>You&apos;ve finished everything on this roadmap.</p>;
  return (
    <ul className="next-list" aria-busy={!ready}>
      {steps.map((s) => (
        <li key={s.kind}>
          <Link href={s.href}>
            <span><small>{names[s.kind]}</small><strong>{s.title}</strong><em>{s.why}</em></span>
            <ArrowRight size={17} aria-hidden="true" />
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function ChapterState({ slug }: { slug: string }) {
  const { progress, ready } = useRoadmap();
  const n = ready ? chapterParts(progress, slug).filter(Boolean).length : 0;
  const done = ready && chapterDone(progress, slug);
  return <span className="state" data-done={done}>{done ? "Finished" : n ? `${n} of 3 parts` : "Not started"}</span>;
}

export function ProjectState({ slug, steps }: { slug: string; steps: number }) {
  const { progress, ready } = useRoadmap();
  const n = ready ? progress.steps[slug]?.length ?? 0 : 0;
  return <span className="mono-sm">{ready && progress.done[`pj:${slug}`] ? "Finished" : n ? `${n} of ${steps} steps` : `${steps} steps`}</span>;
}

export function StepCheck({ slug, index, label }: { slug: string; index: number; label: string }) {
  const { progress, ready, update } = useRoadmap();
  const on = ready && Boolean(progress.steps[slug]?.includes(index));
  return (
    <span className="check">
      <input type="checkbox" checked={on} aria-label={`Done: ${label}`} onChange={() => update((p) => {
        const was = p.steps[slug] ?? [];
        return { ...p, steps: { ...p.steps, [slug]: was.includes(index) ? was.filter((x) => x !== index) : [...was, index].sort((a, b) => a - b) } };
      })} />
    </span>
  );
}

export type WeekView = { n: number; title: string; hours: string; tasks: { key: string; kind: TaskKind; label: string; href?: string; note?: string }[] };

/** A collapsible week. The current week starts open; opening via #week-3 also works. */
export function WeekCard({ week, children }: { week: WeekView; children: ReactNode }) {
  const { outline, progress, ready } = useRoadmap();
  const id = useId();
  const w = outline.weeks[week.n - 1];
  const wp = weekProgress(progress, w);
  const now = ready && currentWeek(progress, outline)?.n === week.n;
  const state = ready && wp.pct === 100 ? "done" : now ? "now" : "todo";

  useEffect(() => {
    const open = () => {
      if (location.hash !== `#week-${week.n}`) return;
      const el = document.getElementById(`week-${week.n}`) as HTMLDetailsElement | null;
      if (el) { el.open = true; el.scrollIntoView(); }
    };
    open();
    window.addEventListener("hashchange", open);
    return () => window.removeEventListener("hashchange", open);
  }, [week.n]);

  return (
    <details className="week" id={`week-${week.n}`} open={now || undefined}>
      <summary>
        <span className="wk" data-state={state} aria-hidden="true">{week.n}</span>
        <span><small>Week {week.n} · {week.hours}</small><strong>{week.title}</strong></span>
        <span className="week-count">{ready ? wp.done : 0}/{wp.total} <ChevronDown size={17} aria-hidden="true" /></span>
      </summary>
      <div className="week-body">
        {children}
        <div>
          <span className="kicker" id={id}>Tasks</span>
          <ul className="tasks" aria-labelledby={id}>
            {week.tasks.map((t) => (
              <li key={t.key} className={ready && progress.done[t.key] ? "is-done" : undefined}>
                <TaskCheck id={t.key} label={t.label} />
                <span className="kind">{taskLabels[t.kind]}</span>
                <span>{t.href ? <Link href={t.href}>{t.label}</Link> : t.label}{t.note && <small>{t.note}</small>}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </details>
  );
}

export function OverallLine() {
  const { outline, progress, ready } = useRoadmap();
  const p = overall(progress, outline);
  return <span>{ready ? `${p.done} of ${p.total} tasks done (${p.pct}%)` : `${p.total} tasks`}</span>;
}

/** Learner type. Changes which chapters count as revision in "what next". */
export function TrackPicker({ tracks }: { tracks: { id: string; title: string; text: string; revise: { title: string; href: string }[] }[] }) {
  const { progress, ready, update } = useRoadmap();
  const chosen = ready ? progress.track : undefined;
  return (
    <div className="grid-3">
      {tracks.map((t) => (
        <div key={t.id} className="card pad stack" style={{ alignContent: "start", gap: "0.8rem" }}>
          <h3 className="h3">{t.title}</h3>
          <p className="small">{t.text}</p>
          {t.revise.length > 0 && <p className="small">Skim as revision: {t.revise.map((r, i) => <span key={r.href}>{i > 0 && ", "}<Link href={r.href}>{r.title}</Link></span>)}.</p>}
          <button type="button" className="chip" style={{ justifySelf: "start" }} aria-pressed={chosen === t.id} onClick={() => update((p) => ({ ...p, track: p.track === t.id ? undefined : t.id }))}>
            {chosen === t.id ? "This is me" : "Choose this"}
          </button>
        </div>
      ))}
    </div>
  );
}
