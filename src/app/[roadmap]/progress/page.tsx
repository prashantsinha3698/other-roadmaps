import type { Metadata } from "next";
import { Backup, Bookmarks, Stats } from "@/components/Backup";
import { Crumbs } from "@/components/Bits";
import { LastVisited, NextUp } from "@/components/Progress";
import { roadmapFrom, type RoadmapParams } from "@/lib/params";
import { pageMeta } from "@/lib/site";

export async function generateMetadata({ params }: RoadmapParams): Promise<Metadata> {
  const r = await roadmapFrom(params);
  return pageMeta({ path: `${r.path}/progress`, title: `${r.short}: your progress`, description: `Your progress, bookmarks and backups for ${r.title}.`, share: r.slug, index: false });
}

export default async function ProgressPage({ params }: RoadmapParams) {
  const r = await roadmapFrom(params);
  return (
    <>
      <Crumbs r={r} items={[{ label: "Progress" }]} />
      <header className="head"><h1 className="display">Your progress</h1><LastVisited /></header>
      <Stats />
      <section className="block"><h2 className="display">What should I learn next?</h2><div className="card pad"><NextUp /></div></section>
      <section className="block" id="bookmarks"><h2 className="display">Bookmarks</h2><Bookmarks /></section>
      <section className="block" id="backup"><h2 className="display">Backup and restore</h2><Backup /></section>
    </>
  );
}
