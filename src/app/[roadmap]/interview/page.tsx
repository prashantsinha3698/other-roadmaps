import type { Metadata } from "next";
import { Crumbs, InterviewItem } from "@/components/Bits";
import FilterList from "@/components/FilterList";
import { roadmapFrom, type RoadmapParams } from "@/lib/params";
import { pageMeta } from "@/lib/site";

const groups = { beginner: "Beginner", intermediate: "Intermediate", advanced: "Advanced", scenario: "Scenario", coding: "Coding" };

export async function generateMetadata({ params }: RoadmapParams): Promise<Metadata> {
  const r = await roadmapFrom(params);
  return pageMeta({ path: `${r.path}/interview`, title: `${r.short}: interview questions`, description: `${r.interview.length} original interview practice questions for ${r.title}, with answers, reasoning and likely follow-ups.`, share: r.slug });
}

export default async function Interview({ params }: RoadmapParams) {
  const r = await roadmapFrom(params);
  return (
    <>
      <Crumbs r={r} items={[{ label: "Interview" }]} />
      <header className="head"><h1 className="display">Interview practice</h1><p className="lead">Say your answer out loud before you open one. These are independent practice questions written for this roadmap, not questions from any exam or company.</p></header>
      <FilterList
        noun={["question", "questions"]} className="plain"
        facets={[
          { name: "group", label: "Type", options: Object.entries(groups).map(([value, label]) => ({ value, label })).filter((o) => r.interview.some((q) => q.group === o.value)) },
          { name: "chapter", label: "Chapter", select: true, options: r.chapters.filter((c) => r.interview.some((q) => q.chapter === c.slug)).map((c) => ({ value: c.slug, label: `${c.n}. ${c.title}` })) },
        ]}
        items={r.interview.map((q) => ({ id: q.q, facets: { group: [q.group], chapter: [q.chapter] }, node: <InterviewItem q={q} r={r} /> }))}
      />
    </>
  );
}
