import type { Metadata } from "next";
import Link from "@/components/Link";
import { notFound } from "next/navigation";
import { ChevronDown } from "lucide-react";
import { Crumbs, fmtDate, Rich } from "@/components/Bits";
import { getRoadmaps } from "@/lib/content";
import { roadmapFrom, type RoadmapParams } from "@/lib/params";
import { pageMeta } from "@/lib/site";

export const dynamicParams = false;
export const generateStaticParams = () => getRoadmaps().filter((r) => r.certifications).map((r) => ({ roadmap: r.slug }));

export async function generateMetadata({ params }: RoadmapParams): Promise<Metadata> {
  const r = await roadmapFrom(params);
  return pageMeta({ path: `${r.path}/certifications`, title: `${r.short}: certification preparation`, description: r.certifications!.description, share: r.slug });
}

export default async function CertificationsPage({ params }: RoadmapParams) {
  const r = await roadmapFrom(params);
  const c = r.certifications ?? notFound();
  return (
    <>
      <Crumbs r={r} items={[{ label: "Certifications" }]} />
      <header className="head">
        <h1 className="display">Certification preparation</h1>
        <Rich as="p" className="lead" text={c.intro} r={r} />
        <p className="callout"><strong>Independent material</strong>This page isn&apos;t made, reviewed or approved by {c.by}. Domains and weights come from the official exam guides; the practice is original. Prices and rules change, so check the official page before you book.</p>
      </header>
      <section>
        <h2 className="display" style={{ marginBottom: "1rem" }}>Who can sit them</h2>
        <ul className="ticks">{c.eligibility.map((x) => <li key={x}><Rich text={x} r={r} /></li>)}</ul>
        <p className="mono-sm" style={{ marginTop: "1rem" }}>Checked {fmtDate(c.checked)}. Sources: {c.sources.map((s, i) => <span key={s.url}>{i > 0 && ", "}<a href={s.url} target="_blank" rel="noopener noreferrer">{s.title}</a></span>)}</p>
      </section>
      <nav className="block btn-row" aria-label="Exams">{c.exams.map((e) => <a key={e.id} className="chip" href={`#${e.id}`}>{e.code}</a>)}{c.others.length > 0 && <a className="chip" href="#more">More exams</a>}</nav>
      {c.exams.map((e) => (
        <section key={e.id} id={e.id} className="block">
          <div className="block-head"><h2 className="display">{e.name}</h2><p>{e.role}</p></div>
          <dl className="gloss card pad" style={{ paddingBlock: "0.5rem" }}>
            <div style={{ borderTop: 0 }}><dt>Status</dt><dd>{e.status}</dd></div>
            <div><dt>Who it&apos;s for</dt><dd><Rich text={e.who} r={r} /></dd></div>
            <div><dt>Prerequisites</dt><dd><Rich text={e.prerequisites} r={r} /></dd></div>
            <div><dt>Format</dt><dd>{e.format}</dd></div>
            <div><dt>Price</dt><dd>{e.price}</dd></div>
            <div><dt>Official links</dt><dd><a href={e.register} target="_blank" rel="noopener noreferrer">Exam page</a> · <a href={e.guide} target="_blank" rel="noopener noreferrer">Where to get the exam guide</a></dd></div>
          </dl>
          <div className="grid-2" style={{ marginTop: "1.75rem" }}>
            <div>
              <h3 className="h3" style={{ marginBottom: "1rem" }}>Domains and where they&apos;re covered</h3>
              <ul className="exam-domains">
                {e.domains.map((d) => (
                  <li key={d.name}><b>{d.weight}%</b><span><strong>{d.name}</strong><br /><span className="small"><Rich text={d.note} r={r} /> {d.chapters.length > 0 && <>Chapters {d.chapters.map((s, i) => <span key={s}>{i > 0 && ", "}<Link href={`${r.path}/chapters/${s}`} title={r.chapters.find((x) => x.slug === s)!.title}>{r.chapters.find((x) => x.slug === s)!.n}</Link></span>)}.</>}</span></span><span className="bar" aria-hidden="true"><i style={{ width: `${d.weight * Math.min(3, 100 / Math.max(...e.domains.map((x) => x.weight)))}%` }} /></span></li>
                ))}
              </ul>
            </div>
            <div className="stack" style={{ alignContent: "start" }}>
              <div><h3 className="h3" style={{ marginBottom: "0.75rem" }}>What you&apos;re expected to do</h3><ul className="ticks small">{e.objectives.map((x) => <li key={x}><Rich text={x} r={r} /></li>)}</ul></div>
              <div><h3 className="h3" style={{ marginBottom: "0.75rem" }}>Hands-on practice</h3><ul className="ticks small">{e.practice.map((x) => <li key={x}><Rich text={x} r={r} /></li>)}</ul></div>
              {e.videos.length > 0 && <div><h3 className="h3" style={{ marginBottom: "0.75rem" }}>Videos</h3><ul className="ticks small">{e.videos.map((id) => { const v = r.videos.find((x) => x.id === id)!; return <li key={id}><span><a href={`https://www.youtube.com/watch?v=${id}`} target="_blank" rel="noopener noreferrer">{v.title}</a> ({v.creator})</span></li>; })}</ul></div>}
            </div>
          </div>
          <div style={{ marginTop: "1.75rem" }}>
            <h3 className="h3" style={{ marginBottom: "0.75rem" }}>Knowledge checks</h3>
            {e.checks.map((k) => <details key={k.q} className="qa"><summary><Rich text={k.q} r={r} /><ChevronDown size={17} aria-hidden="true" /></summary><div className="qa-body"><Rich as="p" text={k.a} r={r} /></div></details>)}
          </div>
          <div style={{ marginTop: "1.75rem" }}><h3 className="h3" style={{ marginBottom: "0.75rem" }}>Revision list</h3><ul className="ticks small">{e.revision.map((x) => <li key={x}><Rich text={x} r={r} /></li>)}</ul></div>
        </section>
      ))}
      {c.others.length > 0 && (
        <section id="more" className="block">
          <div className="block-head"><h2 className="display">More exams worth knowing</h2><p>Not covered in detail here. The official pages list the current topics.</p></div>
          <dl className="gloss card pad" style={{ paddingBlock: "0.5rem" }}>
            {c.others.map((o, i) => <div key={o.name} style={i === 0 ? { borderTop: 0 } : undefined}><dt><a href={o.url} target="_blank" rel="noopener noreferrer">{o.name}</a></dt><dd><Rich text={o.who} r={r} /> <span className="small">{o.facts}</span></dd></div>)}
          </dl>
        </section>
      )}
    </>
  );
}
