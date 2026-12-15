import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Crumbs, fmtDate } from "@/components/Bits";
import { BookmarkButton } from "@/components/Progress";
import Toc from "@/components/Toc";
import { getRoadmaps } from "@/lib/content";
import { renderMarkdown } from "@/lib/markdown";
import { roadmapFrom, type SlugParams } from "@/lib/params";
import { pageMeta } from "@/lib/site";

export const dynamicParams = false;
export const generateStaticParams = () => getRoadmaps().flatMap((r) => r.guides.map((g) => ({ roadmap: r.slug, slug: g.slug })));

async function find(params: SlugParams["params"]) {
  const r = await roadmapFrom(params);
  const { slug } = await params;
  return { r, g: r.guides.find((x) => x.slug === slug) ?? notFound() };
}

export async function generateMetadata({ params }: SlugParams): Promise<Metadata> {
  const { r, g } = await find(params);
  return pageMeta({ path: `${r.path}/guides/${g.slug}`, title: `${g.title} (${r.short})`, description: g.description, share: r.slug, article: g.checked });
}

export default async function GuidePage({ params }: SlugParams) {
  const { r, g } = await find(params);
  const { html, toc } = await renderMarkdown(g.body, r.slug);
  return (
    <div className="chapter">
      <div className="chapter-main">
        <Crumbs r={r} items={[{ label: g.title }]} />
        <header className="head">
          <h1 className="display">{g.title}</h1><p className="lead">{g.description}</p>
          <div className="actions"><BookmarkButton id={`gd:${g.slug}`} mark={{ title: g.title, href: `${r.path}/guides/${g.slug}`, kind: "Guide" }} /><span className="mono-sm">Checked {fmtDate(g.checked)}</span></div>
        </header>
        <details className="toc-inline card"><summary>On this page</summary><Toc items={toc} /></details>
        <div className="prose" dangerouslySetInnerHTML={{ __html: html }} />
      </div>
      <aside className="chapter-aside"><div className="aside-card"><p className="aside-title">On this page</p><Toc items={toc} /></div></aside>
    </div>
  );
}
