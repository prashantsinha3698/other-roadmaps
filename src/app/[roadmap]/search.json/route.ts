import { getGlossary } from "@/lib/content";
import { slugify } from "@/lib/markdown";
import { roadmapFrom, roadmapParams, type RoadmapParams } from "@/lib/params";
import type { Entry } from "@/lib/search";

export const dynamic = "force-static";
export const dynamicParams = false;
export const generateStaticParams = roadmapParams;

const plain = (md: string) => md.replace(/<!--[\s\S]*?-->/g, " ").replace(/```[\s\S]*?```/g, " ").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/[*`>#|]/g, "").replace(/\s+/g, " ").trim();

export async function GET(_req: Request, { params }: RoadmapParams) {
  const r = await roadmapFrom(params);
  const at = r.path;
  const entries: Entry[] = [
    ...r.chapters.map((c) => ({ r: r.slug, kind: "Chapter", title: c.title, href: `${at}/chapters/${c.slug}`, text: plain(`${c.description} ${c.topics.join(", ")}. ${c.body}`) })),
    ...r.guides.map((g) => ({ r: r.slug, kind: "Guide", title: g.title, href: `${at}/guides/${g.slug}`, text: plain(`${g.description} ${g.body}`) })),
    ...r.projects.map((p) => ({ r: r.slug, kind: "Project", title: p.title, href: `${at}/projects/${p.slug}`, text: plain(`${p.description} ${p.problem} ${p.stack.join(", ")}`) })),
    ...r.videos.map((v) => ({ r: r.slug, kind: "Video", title: v.title, href: `${at}/chapters/${v.uses[0].chapter}#watch`, text: plain(`${v.creator}. ${v.why} ${v.uses.map((u) => u.note).join(" ")}`) })),
    ...r.resources.map((x) => ({ r: r.slug, kind: "Resource", title: x.title, href: x.url, text: plain(`${x.publisher}. ${x.note}`) })),
    ...r.interview.map((q) => ({ r: r.slug, kind: "Interview", title: plain(q.q), href: `${at}/interview?chapter=${q.chapter}`, text: plain(q.answer) })),
    ...(r.certifications?.exams ?? []).map((e) => ({ r: r.slug, kind: "Certification", title: e.name, href: `${at}/certifications#${e.id}`, text: plain(`${e.code}. ${e.role} ${e.domains.map((d) => d.name).join(", ")}`) })),
    ...getGlossary().map((g) => ({ r: r.slug, kind: "Term", title: g.term, href: `${at}/resources#term-${slugify(g.term)}`, text: plain(g.text) })),
  ];
  return Response.json(entries);
}
