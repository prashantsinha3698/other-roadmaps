import type { Metadata } from "next";
import Link from "@/components/Link";
import { Crumbs, fmtMinutes, levels } from "@/components/Bits";
import FilterList from "@/components/FilterList";
import { ChapterState } from "@/components/Progress";
import { roadmapFrom, type RoadmapParams } from "@/lib/params";
import { pageMeta } from "@/lib/site";

export async function generateMetadata({ params }: RoadmapParams): Promise<Metadata> {
  const r = await roadmapFrom(params);
  return pageMeta({ path: `${r.path}/chapters`, title: `${r.short}: all chapters`, description: `All ${r.chapters.length} chapters of ${r.title}, in order, each with an article, code, an exercise and a quiz.`, share: r.slug });
}

export default async function Chapters({ params }: RoadmapParams) {
  const r = await roadmapFrom(params);
  return (
    <>
      <Crumbs r={r} items={[{ label: "Chapters" }]} />
      <header className="head"><h1 className="display">Chapters</h1><p className="lead">Each one has an article, working code, an exercise and a quiz. A chapter counts as finished when you&apos;ve done all three parts; the videos are optional.</p></header>
      <FilterList
        className="rows" noun={["chapter", "chapters"]}
        facets={[
          { name: "level", label: "Difficulty", options: Object.entries(levels).map(([value, label]) => ({ value, label })).filter((o) => r.chapters.some((c) => c.level === o.value)) },
          { name: "phase", label: "Phase", options: r.phases.map((p, i) => ({ value: String(i + 1), label: p.title })) },
        ]}
        items={r.chapters.map((c) => ({
          id: c.slug, facets: { level: [c.level], phase: [String(c.phase)] },
          node: (
            <Link className="row" href={`${r.path}/chapters/${c.slug}`}>
              <span className="n">{String(c.n).padStart(2, "0")}</span>
              <span><strong>{c.title}</strong><p>{c.description}</p><span className="mono-sm">{levels[c.level]} · {fmtMinutes(c.minutes)}{c.requires.length > 0 && ` · after ${c.requires.map((s) => r.chapters.find((x) => x.slug === s)!.n).join(", ")}`}</span></span>
              <ChapterState slug={c.slug} />
            </Link>
          ),
        }))}
      />
    </>
  );
}
