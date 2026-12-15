import { roadmapFrom, roadmapParams, type RoadmapParams } from "@/lib/params";
import { publicUrl } from "@/lib/site";

export const dynamic = "force-static";
export const dynamicParams = false;
export const generateStaticParams = roadmapParams;

/**
 * Public address: /roadmaps/<roadmap>/sitemap.xml (a rewrite in next.config.ts). A folder named
 * "sitemap.xml" is a special case in Next.js, and isn't prerendered once per roadmap.
 * Listed in the main site's robots.txt.
 */
export async function GET(_req: Request, { params }: RoadmapParams) {
  const r = await roadmapFrom(params);
  const at = r.path;
  const pages: [string, string][] = [
    ...["", "/timeline", "/chapters", "/videos", "/projects", "/interview", "/resources", ...(r.certifications ? ["/certifications"] : [])].map((p): [string, string] => [at + p, r.checked]),
    ...r.guides.map((g): [string, string] => [`${at}/guides/${g.slug}`, g.checked]),
    ...r.chapters.map((c): [string, string] => [`${at}/chapters/${c.slug}`, c.checked]),
    ...r.projects.map((p): [string, string] => [`${at}/projects/${p.slug}`, r.checked]),
  ];
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages.map(([p, d]) => `<url><loc>${publicUrl(p)}</loc><lastmod>${d}</lastmod></url>`).join("\n")}\n</urlset>\n`;
  return new Response(xml, { headers: { "Content-Type": "application/xml; charset=utf-8" } });
}
