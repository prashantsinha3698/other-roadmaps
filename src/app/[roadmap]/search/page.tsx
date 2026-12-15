import type { Metadata } from "next";
import { Crumbs } from "@/components/Bits";
import Search from "@/components/Search";
import { getRoadmaps } from "@/lib/content";
import { roadmapFrom, type RoadmapParams } from "@/lib/params";
import { pageMeta } from "@/lib/site";

export async function generateMetadata({ params }: RoadmapParams): Promise<Metadata> {
  const r = await roadmapFrom(params);
  return pageMeta({ path: `${r.path}/search`, title: `Search ${r.short}`, description: `Search the chapters, videos, projects and interview questions in ${r.title}.`, share: r.slug, index: false });
}

export default async function SearchPage({ params }: RoadmapParams) {
  const r = await roadmapFrom(params);
  return (
    <>
      <Crumbs r={r} items={[{ label: "Search" }]} />
      <header className="head"><h1 className="display">Search</h1></header>
      <Search here={r.slug} sources={getRoadmaps().map((x) => ({ slug: x.slug, title: x.short }))} />
    </>
  );
}
