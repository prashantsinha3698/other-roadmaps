import type { Metadata } from "next";
import { Crumbs, levels, ProjectCard } from "@/components/Bits";
import FilterList from "@/components/FilterList";
import { roadmapFrom, type RoadmapParams } from "@/lib/params";
import { pageMeta } from "@/lib/site";

export async function generateMetadata({ params }: RoadmapParams): Promise<Metadata> {
  const r = await roadmapFrom(params);
  return pageMeta({ path: `${r.path}/projects`, title: `${r.short}: projects`, description: `${r.projects.length} portfolio projects for ${r.title}, with requirements, steps, tests and a README guide.`, share: r.slug });
}

export default async function Projects({ params }: RoadmapParams) {
  const r = await roadmapFrom(params);
  return (
    <>
      <Crumbs r={r} items={[{ label: "Projects" }]} />
      <header className="head"><h1 className="display">Projects</h1><p className="lead">Briefs for you to build, not finished apps to copy. Each one has requirements, steps, tests to write and advice for the README.</p></header>
      <FilterList
        className="grid-2" noun={["project", "projects"]}
        facets={[
          { name: "level", label: "Difficulty", options: Object.entries(levels).map(([value, label]) => ({ value, label })).filter((o) => r.projects.some((v) => v.level === o.value)) },
          { name: "chapter", label: "Uses chapter", select: true, options: r.chapters.filter((c) => r.projects.some((p) => p.requires.includes(c.slug))).map((c) => ({ value: c.slug, label: `${c.n}. ${c.title}` })) },
        ]}
        items={r.projects.map((p) => ({ id: p.slug, facets: { level: [p.level], chapter: p.requires }, node: <ProjectCard p={p} r={r} /> }))}
      />
    </>
  );
}
