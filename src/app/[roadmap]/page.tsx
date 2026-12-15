import type { Metadata } from "next";
import Link from "@/components/Link";
import { ProjectCard, Rich } from "@/components/Bits";
import { LastVisited, NextUp, StartButton, TrackPicker, Trail } from "@/components/Progress";
import { roadmapFrom, type RoadmapParams } from "@/lib/params";
import { ldJson, pageMeta, PERSON_ID, publicUrl } from "@/lib/site";

export async function generateMetadata({ params }: RoadmapParams): Promise<Metadata> {
  const r = await roadmapFrom(params);
  return pageMeta({ path: r.path, title: r.title, description: r.description, share: r.slug });
}

export default async function Landing({ params }: RoadmapParams) {
  const r = await roadmapFrom(params);
  const questions = r.chapters.reduce((n, c) => n + c.quiz.length, 0);
  const course = {
    "@context": "https://schema.org", "@type": "Course", name: r.title, description: r.description, url: publicUrl(r.path),
    isAccessibleForFree: true, inLanguage: "en", educationalLevel: r.difficulty, teaches: r.skills,
    provider: { "@id": PERSON_ID, "@type": "Person", name: "Prashant Sinha" },
    hasCourseInstance: { "@type": "CourseInstance", courseMode: "online", courseWorkload: `P${r.weeks.length}W` },
  };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={ldJson(course)} />
      <section className="land">
        <div className="land-text">
          <h1 className="display">{r.heading}</h1>
          <Rich as="p" className="lead" text={r.lead} r={r} />
          <p className="mono-sm">{r.difficulty} · {r.weeksNote} · {r.hours} · Free, no account</p>
          <div className="btn-row">
            <StartButton href={`${r.path}/chapters/${r.chapters[0].slug}`} />
            <Link className="btn" href={`${r.path}/timeline`}>See the {r.weeks.length} weeks</Link>
          </div>
          <LastVisited />
        </div>
        <div className="term" aria-hidden="true">
          <div className="term-bar"><i /><i /><i /><span>{r.session.file}</span></div>
          <div className="term-body">{r.session.lines.map((l, i) => <span key={i} className={l.t}>{l.s}</span>)}</div>
        </div>
      </section>

      <Trail phases={r.phases} />

      <section className="block">
        <dl className="stats">
          <div><dt>Weeks</dt><dd>{r.weeks.length}</dd></div>
          <div><dt>Chapters</dt><dd>{r.chapters.length}</dd></div>
          <div><dt>Projects</dt><dd>{r.projects.length}</dd></div>
          <div><dt>Quiz questions</dt><dd>{questions}</dd></div>
        </dl>
      </section>

      <section className="block grid-2">
        <div className="card pad"><h2 className="h3" style={{ marginBottom: "1rem" }}>What should I learn next?</h2><NextUp /></div>
        <div className="card pad"><h2 className="h3" style={{ marginBottom: "1rem" }}>Before you start</h2><ul className="ticks">{r.prerequisites.map((p) => <li key={p}><Rich text={p} r={r} /></li>)}</ul></div>
      </section>

      <section className="block">
        <div className="block-head"><h2 className="display">Where are you starting from?</h2><p>Pick one and the “learn next” suggestions skip what you can treat as revision. You can change it whenever you like.</p></div>
        <TrackPicker tracks={r.tracks.map((t) => ({ id: t.id, title: t.title, text: t.text, revise: t.revise.map((s) => ({ title: r.chapters.find((c) => c.slug === s)!.title, href: `${r.path}/chapters/${s}` })) }))} />
      </section>

      <section className="block">
        <h2 className="display">What you&apos;ll be able to build</h2>
        <div className="grid-3">{r.builds.map((b) => <div key={b.title}><h3 className="h3">{b.title}</h3><p className="small" style={{ marginTop: "0.4rem" }}>{b.text}</p></div>)}</div>
      </section>

      <section className="block">
        <h2 className="display">Projects</h2>
        <div className="grid-3">{r.projects.map((p) => <ProjectCard key={p.slug} p={p} r={r} />)}</div>
      </section>

      <section className="block grid-2">
        <div><h2 className="display" style={{ marginBottom: "1.1rem", fontSize: "2rem" }}>Who it&apos;s for</h2><ul className="ticks">{r.audience.map((a) => <li key={a}><span>{a}</span></li>)}</ul></div>
        <div><h2 className="display" style={{ marginBottom: "1.1rem", fontSize: "2rem" }}>What you&apos;ll learn</h2><div className="tag-row">{r.skills.map((s) => <span key={s} className="tag">{s}</span>)}</div></div>
      </section>

      {r.certifications && (
        <section className="block card pad stack">
          <h2 className="h3">Preparing for an exam?</h2>
          <Rich as="p" text={r.certifications.intro} r={r} />
          <div><Link className="btn" href={`${r.path}/certifications`}>Certification preparation</Link></div>
        </section>
      )}
      <p className="mono-sm" style={{ marginTop: "3rem" }}>Facts, versions and links last checked {r.checked}.</p>
    </>
  );
}
