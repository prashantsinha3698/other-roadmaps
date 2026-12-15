import type { Metadata } from "next";
import { Crumbs, kindNames, levels, ResourceItem, Rich } from "@/components/Bits";
import FilterList from "@/components/FilterList";
import { getGlossary } from "@/lib/content";
import { slugify } from "@/lib/markdown";
import { roadmapFrom, type RoadmapParams } from "@/lib/params";
import { pageMeta } from "@/lib/site";

export async function generateMetadata({ params }: RoadmapParams): Promise<Metadata> {
  const r = await roadmapFrom(params);
  return pageMeta({ path: `${r.path}/resources`, title: `${r.short}: resources and glossary`, description: `Official documentation, courses and repositories for ${r.title}, mapped to chapters, plus a plain-English glossary.`, share: r.slug });
}

export default async function Resources({ params }: RoadmapParams) {
  const r = await roadmapFrom(params);
  return (
    <>
      <Crumbs r={r} items={[{ label: "Resources" }]} />
      <header className="head"><h1 className="display">Resources and glossary</h1><p className="lead">Official sources first. Every link here was opened and checked before it was added.</p></header>
      <FilterList
        className="links" noun={["resource", "resources"]}
        facets={[
          { name: "type", label: "Type", options: Object.entries(kindNames).map(([value, label]) => ({ value, label })).filter((o) => r.resources.some((x) => x.kind === o.value)) },
          { name: "level", label: "Difficulty", options: Object.entries(levels).map(([value, label]) => ({ value, label })).filter((o) => r.resources.some((x) => x.level === o.value)) },
          { name: "chapter", label: "Chapter", select: true, options: r.chapters.map((c) => ({ value: c.slug, label: `${c.n}. ${c.title}` })) },
        ]}
        items={r.resources.map((x) => ({ id: x.url, facets: { type: [x.kind], level: [x.level], chapter: x.chapters }, node: <ResourceItem x={x} /> }))}
      />
      <section className="block" id="glossary">
        <h2 className="display">Glossary</h2>
        <dl className="gloss">{getGlossary().map((g) => <div key={g.term} id={`term-${slugify(g.term)}`}><dt>{g.term}</dt><dd><Rich text={g.text} r={r} /></dd></div>)}</dl>
      </section>
    </>
  );
}
