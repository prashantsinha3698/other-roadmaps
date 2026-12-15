import type { Metadata } from "next";
import Link from "@/components/Link";
import { getRoadmaps } from "@/lib/content";
import { site } from "@/lib/site";

// On prashantsinha.dev, /roadmaps is the main site's page. This one only shows on this app's own URL and in local dev.
export const metadata: Metadata = { title: "Roadmaps", robots: { index: false, follow: true }, alternates: { canonical: `${site.url}/roadmaps` } };

export default function Index() {
  return (
    <main id="main" className="view">
      <div className="head"><h1 className="display">Roadmaps</h1><p className="lead">Pick one to start. Each keeps its own progress.</p></div>
      <div className="grid-3">
        {getRoadmaps().map((r) => (
          <Link key={r.slug} href={r.path} className="card card-lift project-card"><h2 className="h3">{r.title}</h2><p>{r.description}</p><span className="mono-sm">{r.weeks.length} weeks · {r.chapters.length} chapters</span></Link>
        ))}
        <a href={`${site.url}/roadmaps/salesforce`} className="card card-lift project-card"><h2 className="h3">Salesforce Mastery</h2><p>From your first org to Admin, Platform Developer and Agentforce Specialist.</p></a>
      </div>
    </main>
  );
}
