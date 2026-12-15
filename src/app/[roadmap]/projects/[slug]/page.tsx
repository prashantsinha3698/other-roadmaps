import type { Metadata } from "next";
import Link from "@/components/Link";
import { notFound } from "next/navigation";
import { Crumbs, levels, Rich } from "@/components/Bits";
import { BookmarkButton, DoneButton, ProjectState, StepCheck, Visit } from "@/components/Progress";
import { getRoadmaps } from "@/lib/content";
import { renderCode, renderMarkdown } from "@/lib/markdown";
import { roadmapFrom, type SlugParams } from "@/lib/params";
import { pageMeta } from "@/lib/site";

export const dynamicParams = false;
export const generateStaticParams = () => getRoadmaps().flatMap((r) => r.projects.map((p) => ({ roadmap: r.slug, slug: p.slug })));

async function find(params: SlugParams["params"]) {
  const r = await roadmapFrom(params);
  const { slug } = await params;
  return { r, p: r.projects.find((x) => x.slug === slug) ?? notFound() };
}

export async function generateMetadata({ params }: SlugParams): Promise<Metadata> {
  const { r, p } = await find(params);
  return pageMeta({ path: `${r.path}/projects/${p.slug}`, title: `Project: ${p.title} (${r.short})`, description: p.description, share: r.slug });
}

export default async function ProjectPage({ params }: SlugParams) {
  const { r, p } = await find(params);
  const here = `${r.path}/projects/${p.slug}`;
  const { html } = await renderMarkdown(p.body, r.slug);
  const readme = await renderCode([
    `# ${p.title}`, "", p.description, "",
    "## What it does", "", "<!-- Two or three sentences in your own words, plus a screenshot or a short recording. -->", "",
    "## Run it", "", "```bash", ...p.run, "```", "",
    "## How it's put together", "", "<!-- The architecture diagram, and one line on each part. -->", "",
    "## Tests", "", "```bash", "uv run pytest", "```", "",
    "## Decisions and limits", "", "<!-- What you chose and why. What it doesn't handle yet. Only claim what you have tested. -->",
  ].join("\n"), 'markdown title="README.md"');
  return (
    <>
      <Visit href={here} title={p.title} slug={p.slug} />
      <div style={{ maxWidth: "54rem" }}>
        <Crumbs r={r} items={[{ label: "Projects", href: `${r.path}/projects` }, { label: p.title }]} />
        <header className="head">
          <h1 className="display">{p.title}</h1>
          <p className="lead">{p.description}</p>
          <p className="meta"><span>{levels[p.level]}</span><span>{p.hours}</span><ProjectState slug={p.slug} steps={p.steps.length} /></p>
          <div className="actions"><BookmarkButton id={`pj:${p.slug}`} mark={{ title: p.title, href: here, kind: "Project" }} /></div>
        </header>
        <section className="card pad facts">
          <div><span className="kicker">The problem</span><Rich as="p" className="small" text={p.problem} r={r} /></div>
          <div><span className="kicker">Where you&apos;d see it</span><Rich as="p" className="small" text={p.usecase} r={r} /></div>
          <div><span className="kicker">Chapters it uses</span><ul className="plain small">{p.requires.map((s) => { const c = r.chapters.find((x) => x.slug === s)!; return <li key={s}><Link href={`${r.path}/chapters/${s}`}>{c.n}. {c.title}</Link></li>; })}</ul></div>
          <div><span className="kicker">Stack</span><p className="small">{p.stack.join(" · ")}</p></div>
        </section>
        <section className="block"><h2 className="display">Requirements</h2><ul className="ticks">{p.requirements.map((x) => <li key={x}><Rich text={x} r={r} /></li>)}</ul></section>
        <section className="block"><div className="prose" dangerouslySetInnerHTML={{ __html: html }} /></section>
        <section className="block">
          <h2 className="display">Build it</h2>
          <ol className="plain stack">
            {p.steps.map((s, i) => (
              <li key={s.title} className="card pad" style={{ display: "grid", gridTemplateColumns: "auto minmax(0, 1fr)", gap: "1rem" }}>
                <StepCheck slug={p.slug} index={i} label={s.title} />
                <div><h3 style={{ fontSize: "1.08rem", lineHeight: 1.4 }}>{i + 1}. {s.title}</h3><Rich as="p" className="small" text={s.text} r={r} /></div>
              </li>
            ))}
          </ol>
        </section>
        <section className="block"><h2 className="display">What you should end up with</h2><Rich as="p" text={p.result} r={r} /></section>
        <section className="block"><h2 className="display">Tests to write</h2><ul className="ticks">{p.tests.map((x) => <li key={x}><Rich text={x} r={r} /></li>)}</ul></section>
        <section className="block"><h2 className="display">Where people get stuck</h2><dl className="gloss">{p.challenges.map(([a, b]) => <div key={a}><dt><Rich text={a} r={r} /></dt><dd><Rich text={b} r={r} /></dd></div>)}</dl></section>
        <section className="block"><h2 className="display">If you want to take it further</h2><ul className="ticks">{p.extensions.map((x) => <li key={x}><Rich text={x} r={r} /></li>)}</ul></section>
        <section className="block">
          <div className="block-head"><h2 className="display">README starter</h2><p>For your repository. Replace the comments, and only describe what you built and tested yourself.</p></div>
          <div dangerouslySetInnerHTML={{ __html: readme }} />
          <div className="actions" style={{ marginTop: "2rem" }}><DoneButton id={`pj:${p.slug}`} todo="I've built it" done="Project finished" /><Link className="btn" href={`${r.path}/projects`}>All projects</Link></div>
        </section>
      </div>
    </>
  );
}
