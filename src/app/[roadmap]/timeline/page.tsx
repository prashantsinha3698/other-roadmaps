import type { Metadata } from "next";
import Link from "@/components/Link";
import { Crumbs, Rich } from "@/components/Bits";
import { OverallLine, WeekCard } from "@/components/Progress";
import { roadmapFrom, type RoadmapParams } from "@/lib/params";
import { pageMeta } from "@/lib/site";

export async function generateMetadata({ params }: RoadmapParams): Promise<Metadata> {
  const r = await roadmapFrom(params);
  return pageMeta({ path: `${r.path}/timeline`, title: `${r.short}: week by week`, description: `The ${r.weeks.length}-week study plan for ${r.title}: topics, reading, videos, exercises and what finishing each week means.`, share: r.slug });
}

export default async function Timeline({ params }: RoadmapParams) {
  const r = await roadmapFrom(params);
  return (
    <>
      <Crumbs r={r} items={[{ label: "Timeline" }]} />
      <header className="head">
        <h1 className="display">Week by week</h1>
        <p className="lead">A week is an amount of work, not a deadline. If one takes you two calendar weeks, nothing breaks.</p>
        <p className="meta"><OverallLine /><span>{r.hours}</span></p>
      </header>
      {r.phases.length > 4 && <nav className="btn-row" aria-label="Phases">{r.phases.map((ph, i) => <a key={ph.title} className="chip" href={`#phase-${i + 1}`}>{i + 1}. {ph.title}</a>)}</nav>}
      {r.phases.map((ph, i) => (
        <section key={ph.title} className="phase" id={`phase-${i + 1}`}>
          <div className="phase-head">
            <div><h2 className="display">{i + 1}. {ph.title}</h2><p style={{ marginTop: "0.5rem" }}>{ph.text}</p></div>
          </div>
          {r.weeks.filter((w) => w.phase === i + 1).map((w) => (
            <WeekCard key={w.n} week={{ n: w.n, title: w.title, hours: w.hours, tasks: w.tasks.map(({ key, kind, label, href, note }) => ({ key, kind, label, href, note })) }}>
              <div className="week-cols">
                <div><span className="kicker">You&apos;ll be able to</span><ul className="ticks small">{w.objectives.map((o) => <li key={o}><Rich text={o} r={r} /></li>)}</ul></div>
                <div>
                  <span className="kicker">Topics</span><p className="small">{w.topics.join(" · ")}</p>
                  <span className="kicker" style={{ marginTop: "1rem" }}>Chapters</span>
                  <p className="small">{w.chapters.map((s, j) => { const c = r.chapters.find((x) => x.slug === s)!; return <span key={s}>{j > 0 && ", "}<Link href={`${r.path}/chapters/${s}`}>{c.n}. {c.title}</Link></span>; })}</p>
                </div>
                <div><span className="kicker">You&apos;re done when</span><Rich as="p" className="small" text={w.done} r={r} /></div>
              </div>
            </WeekCard>
          ))}
        </section>
      ))}
    </>
  );
}
