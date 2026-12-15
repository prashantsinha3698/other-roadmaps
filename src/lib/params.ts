import { notFound } from "next/navigation";
import { getRoadmap, getRoadmaps } from "./content.ts";

export type RoadmapParams = { params: Promise<{ roadmap: string }> };
export type SlugParams = { params: Promise<{ roadmap: string; slug: string }> };

export const roadmapParams = () => getRoadmaps().map((r) => ({ roadmap: r.slug }));

export async function roadmapFrom(params: Promise<{ roadmap: string }>) {
  return getRoadmap((await params).roadmap) ?? notFound();
}
