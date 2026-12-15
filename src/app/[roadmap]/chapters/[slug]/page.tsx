import type { Metadata } from "next";
import Link from "@/components/Link";
import { notFound } from "next/navigation";
import { Crumbs, fmtDate, fmtMinutes, levels, ProjectCard, ResourceItem, Rich, VideoCard } from "@/components/Bits";
import { BookmarkButton, DoneButton, Visit } from "@/components/Progress";
import Quiz from "@/components/Quiz";
import Toc from "@/components/Toc";
import { getRoadmaps, resolveRef } from "@/lib/content";
import { inline, renderCode, renderMarkdown } from "@/lib/markdown";
import { roadmapFrom, type SlugParams } from "@/lib/params";
import { ldJson, pageMeta, PERSON_ID, publicUrl } from "@/lib/site";

export const dynamicParams = false;
export const generateStaticParams = () => getRoadmaps().flatMap((r) => r.chapters.map((c) => ({ roadmap: r.slug, slug: c.slug })));

async function find(params: SlugParams["params"]) {
  const r = await roadmapFrom(params);
  const { slug } = await params;
  return { r, c: r.chapters.find((x) => x.slug === slug) ?? notFound() };
}

export async function generateMetadata({ params }: SlugParams): Promise<Metadata> {
  const { r, c } = await find(params);
  return pageMeta({ path: `${r.path}/chapters/${c.slug}`, title: `${c.title} (${r.short})`, description: c.description, share: r.slug, article: c.checked });
}

export default async function ChapterPage({ params }: SlugParams) {
  const { r, c } = await find(params);
  const here = `${r.path}/chapters/${c.slug}`;
  const { html, toc, words } = await renderMarkdown(c.body, r.slug);
  const videos = r.videos.flatMap((v) => v.uses.filter((u) => u.chapter === c.slug).slice(0, 1).map((u) => ({ v, role: u.role }))).sort((a, b) => (a.role === b.role ? 0 : a.role === "primary" ? -1 : 1));
  const resources = r.resources.filter((x) => x.chapters.includes(c.slug));
  const projects = r.projects.filter((p) => p.requires.includes(c.slug));
  const interview = r.interview.filter((q) => q.chapter === c.slug).length;
  const quiz = await Promise.all(c.quiz.map(async (q) => ({
    q: inline(q.q, r.slug), kind: q.kind, answer: q.answer,
    code: q.code ? await renderCode(q.code.trimEnd(), q.lang) : undefined,
    options: q.options.map(([text, why]) => ({ text: inline(text, r.slug), why: inline(why, r.slug) })),
  })));
  const prev = r.chapters[c.n - 2], next = r.chapters[c.n];
  const contents = [...(videos.length ? [{ id: "watch", text: "Watch" }] : []), ...toc, { id: "exercise", text: "Exercise" }, { id: "quiz", text: "Quiz" }, { id: "more", text: "Go further" }];
  const ex = c.exercise;
  const article = {
    "@context": "https://schema.org", "@type": "TechArticle", headline: c.article, description: c.description, url: publicUrl(here), dateModified: c.checked,
    inLanguage: "en", proficiencyLevel: levels[c.level], wordCount: words, author: { "@id": PERSON_ID, "@type": "Person", name: "Prashant Sinha" },
    isPartOf: { "@type": "Course", name: r.title, url: publicUrl(r.path) },
  };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={ldJson(article)} />
      <Visit href={here} title={c.title} slug={c.slug} />
      <div className="chapter">
        <div className="chapter-main">
          <Crumbs r={r} items={[{ label: "Chapters", href: `${r.path}/chapters` }, { label: String(c.n) }]} />
          <header className="head">
            <h1 className="display">{c.title}</h1>
            <p className="lead">{c.description}</p>
            <p className="meta">
              <span>Chapter {c.n} of {r.chapters.length}</span><span>{levels[c.level]}</span><span>About {fmtMinutes(c.minutes)}</span>
              <Link href={`${r.path}/timeline#week-${c.weeks[0]}`}>Week {c.weeks.join(" and ")}</Link>
            </p>
            <div className="actions"><BookmarkButton id={`ch:${c.slug}`} mark={{ title: c.title, href: here, kind: "Chapter" }} /><a className="btn btn-sm" href="#quiz">Test yourself first</a></div>
          </header>

          <details className="toc-inline card"><summary>On this page</summary><Toc items={contents} /></details>

          <section className="card pad facts" aria-label="Chapter overview">
            <div><span className="kicker">You&apos;ll learn to</span><ul className="ticks small">{c.objectives.map((o) => <li key={o}><Rich text={o} r={r} /></li>)}</ul></div>
            <div className="stack" style={{ alignContent: "start" }}>
              <div><span className="kicker">Builds on</span>{c.requires.length ? <ul className="plain small">{c.requires.map((s) => { const p = r.chapters.find((x) => x.slug === s)!; return <li key={s}><Link href={`${r.path}/chapters/${s}`}>{p.n}. {p.title}</Link></li>; })}</ul> : <p className="small">Nothing. You can start here.</p>}</div>
              <div><span className="kicker">Why it comes now</span><Rich as="p" className="small" text={c.why} r={r} /></div>
              <div><span className="kicker">When you finish</span><Rich as="p" className="small" text={c.outcome} r={r} /></div>
            </div>
          </section>

          {videos.length > 0 && (
            <section className="block" id="watch">
              <h2 className="display">Watch</h2>
              <div className="stack">{videos.map(({ v }) => <VideoCard key={v.id} v={v} r={r} chapter={c.slug} />)}</div>
            </section>
          )}

          <section className="block">
            <div className="block-head"><h2 className="display">{c.article}</h2><p className="mono-sm">{Math.max(1, Math.round(words / 220))} min read{c.versions && ` · Written for ${c.versions}`} · Checked {fmtDate(c.checked)}</p></div>
            <div className="prose" dangerouslySetInnerHTML={{ __html: html }} />
            <div className="actions" style={{ marginTop: "2rem" }}><DoneButton id={`ch:${c.slug}`} todo="Mark as read" done="Read" /></div>
          </section>

          <section className="block" id="exercise">
            <h2 className="display">Exercise: {ex.title}</h2>
            <div className="card pad sheet">
              <Rich as="p" text={ex.goal} r={r} />
              <ol className="steps">{ex.steps.map((s) => <li key={s}><Rich text={s} r={r} /></li>)}</ol>
              <div><h3>Expected result</h3><Rich as="p" text={ex.expected} r={r} /></div>
              {ex.hints.length > 0 && <div>{ex.hints.map((h, i) => <details key={h} className="reveal"><summary>Hint {i + 1}</summary><Rich as="p" className="small" text={h} r={r} /></details>)}</div>}
              <div><h3>Check your work</h3><ul className="ticks">{ex.checklist.map((s) => <li key={s}><Rich text={s} r={r} /></li>)}</ul></div>
              {ex.challenge && <div><h3>Go further</h3><Rich as="p" text={ex.challenge} r={r} /></div>}
              <div><DoneButton id={`ex:${c.slug}`} todo="I've done it" done="Exercise done" /></div>
            </div>
          </section>

          <section className="block" id="quiz">
            <div className="block-head"><h2 className="display">Quiz</h2><p>{c.quiz.length} questions. Your first answer counts, and every option is explained once you&apos;ve picked.</p></div>
            <Quiz slug={c.slug} items={quiz} />
          </section>

          <section className="block" id="more">
            <h2 className="display">Go further</h2>
            <div className="stack">
              {projects.length > 0 && <div className="grid-2">{projects.slice(0, 2).map((p) => <ProjectCard key={p.slug} p={p} r={r} />)}</div>}
              <ul className="links">
                {c.related.map((x) => { const t = resolveRef(x.to, r.slug); return <li key={x.to}><span className="mono-sm">{t.external ? `From the ${t.roadmap.short} roadmap` : "Related"}</span><Link href={t.href}>{t.title}</Link><p>{x.why}</p></li>; })}
                {resources.map((x) => <li key={x.url}><ResourceItem x={x} /></li>)}
                {interview > 0 && <li><span className="mono-sm">Interview practice</span><Link href={`${r.path}/interview?chapter=${c.slug}`}>{interview} {interview === 1 ? "question" : "questions"} on this chapter</Link></li>}
              </ul>
            </div>
          </section>

          <nav className="pager" aria-label="Chapters">
            {prev && <Link className="card card-lift" href={`${r.path}/chapters/${prev.slug}`}><small>Previous</small><strong>{prev.n}. {prev.title}</strong></Link>}
            {next ? <Link className="card card-lift next" href={`${r.path}/chapters/${next.slug}`}><small>Next</small><strong>{next.n}. {next.title}</strong></Link>
              : <Link className="card card-lift next" href={`${r.path}/projects`}><small>Last chapter done</small><strong>Pick a project to build</strong></Link>}
          </nav>
        </div>
        <aside className="chapter-aside"><div className="aside-card"><p className="aside-title">On this page</p><Toc items={contents} /></div></aside>
      </div>
    </>
  );
}
