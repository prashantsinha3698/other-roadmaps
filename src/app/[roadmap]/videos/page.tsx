import type { Metadata } from "next";
import { Crumbs, levels, VideoCard } from "@/components/Bits";
import FilterList from "@/components/FilterList";
import { roadmapFrom, type RoadmapParams } from "@/lib/params";
import { pageMeta } from "@/lib/site";

export async function generateMetadata({ params }: RoadmapParams): Promise<Metadata> {
  const r = await roadmapFrom(params);
  return pageMeta({ path: `${r.path}/videos`, title: `${r.short}: video guide`, description: `${r.videos.length} free videos for ${r.title}, with the exact part to watch for each chapter.`, share: r.slug });
}

export default async function Videos({ params }: RoadmapParams) {
  const r = await roadmapFrom(params);
  return (
    <>
      <Crumbs r={r} items={[{ label: "Videos" }]} />
      <header className="head"><h1 className="display">Video guide</h1><p className="lead">Every video is free on YouTube and belongs to its creator. Long ones are split, so you only watch the part a chapter needs.</p></header>
      <FilterList
        noun={["video", "videos"]}
        facets={[
          { name: "chapter", label: "Chapter", select: true, options: r.chapters.map((c) => ({ value: c.slug, label: `${c.n}. ${c.title}` })) },
          { name: "level", label: "Difficulty", options: Object.entries(levels).map(([value, label]) => ({ value, label })).filter((o) => r.videos.some((v) => v.level === o.value)) },
          { name: "length", label: "Length", options: [{ value: "short", label: "Under 15 min" }, { value: "mid", label: "15 to 60 min" }, { value: "long", label: "Over an hour" }] },
        ]}
        items={r.videos.map((v) => ({ id: v.id, facets: { chapter: v.uses.map((u) => u.chapter), level: [v.level], length: [v.seconds < 900 ? "short" : v.seconds <= 3600 ? "mid" : "long"] }, node: <VideoCard v={v} r={r} /> }))}
      />
    </>
  );
}
