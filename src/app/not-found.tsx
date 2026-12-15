import Link from "@/components/Link";
import { getRoadmaps } from "@/lib/content";

export default function NotFound() {
  return (
    <main id="main" className="view">
      <div className="head"><h1 className="display">That page isn&apos;t here</h1><p className="lead">The link may be old or mistyped. Every roadmap is below.</p></div>
      <div className="btn-row">{getRoadmaps().map((r) => <Link key={r.slug} className="btn" href={r.path}>{r.short}</Link>)}</div>
    </main>
  );
}
