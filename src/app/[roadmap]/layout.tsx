import Rail, { type RailLink } from "@/components/Rail";
import RoadmapProvider from "@/components/RoadmapProvider";
import { getRoadmaps } from "@/lib/content";
import { outlineOf } from "@/lib/outline";
import { roadmapFrom, roadmapParams } from "@/lib/params";

export const dynamicParams = false;
export const generateStaticParams = roadmapParams;

export default async function RoadmapLayout({ params, children }: { params: Promise<{ roadmap: string }>; children: React.ReactNode }) {
  const r = await roadmapFrom(params);
  const at = r.path;
  const links: RailLink[] = [
    { href: at, label: "Overview", icon: "home" },
    { href: `${at}/timeline`, label: "Timeline", icon: "timeline", count: r.weeks.length },
    { href: `${at}/chapters`, label: "Chapters", icon: "chapters", count: r.chapters.length },
    { href: `${at}/videos`, label: "Videos", icon: "videos", count: r.videos.length },
    { href: `${at}/projects`, label: "Projects", icon: "projects", count: r.projects.length },
    ...r.guides.map((g) => ({ href: `${at}/guides/${g.slug}`, label: g.title, icon: "guide" })),
    ...(r.certifications ? [{ href: `${at}/certifications`, label: "Certifications", icon: "certifications", count: r.certifications.exams.length }] : []),
    { href: `${at}/interview`, label: "Interview", icon: "interview", count: r.interview.length },
    { href: `${at}/resources`, label: "Resources and glossary", icon: "resources" },
    { href: `${at}/search`, label: "Search", icon: "search" },
    { href: `${at}/progress`, label: "Progress", icon: "progress" },
  ];
  const others = [
    ...getRoadmaps().filter((x) => x.slug !== r.slug).map((x) => ({ href: x.path, title: x.short })),
    { href: "/roadmaps/salesforce", title: "Salesforce", external: true },
  ];
  return (
    <RoadmapProvider key={r.slug} outline={outlineOf(r)}>
      <div className="shell">
        <Rail links={links} others={others} />
        <main id="main" className="view">{children}</main>
      </div>
    </RoadmapProvider>
  );
}
