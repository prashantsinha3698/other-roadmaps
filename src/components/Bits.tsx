/** Server-rendered pieces shared by pages. */
import Link from "@/components/Link";
import { ChevronDown, ExternalLink } from "lucide-react";
import type { Project, Roadmap } from "@/lib/content";
import { inline, renderCode } from "@/lib/markdown";
import type { InterviewQuestion, Resource, Video } from "@/lib/schema";
import { toClock, toSeconds } from "@/lib/tasks";
import { BookmarkButton, ProjectState, TaskCheck } from "./Progress";
import VideoThumb from "./VideoThumb";

export const levels = { beginner: "Beginner", intermediate: "Intermediate", advanced: "Advanced" } as const;
export const fmtDate = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
export const fmtMinutes = (m: number) => (m < 60 ? `${m} min` : `${Math.round(m / 30) / 2} h`);

/** One line of Markdown. */
export function Rich({ text, r, as: As = "span", className }: { text: string; r: Roadmap; as?: "span" | "p" | "div" | "li"; className?: string }) {
  return <As className={`rich${className ? ` ${className}` : ""}`} dangerouslySetInnerHTML={{ __html: inline(text, r.slug) }} />;
}

export function Crumbs({ r, items }: { r: Roadmap; items: { label: string; href?: string }[] }) {
  return (
    <nav className="crumbs" aria-label="Breadcrumb">
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- the main site's page, not this app's */}
      <a href="/roadmaps">Roadmaps</a><span aria-hidden="true">/</span><Link href={r.path}>{r.short}</Link>
      {items.map((i) => <span key={i.label} style={{ display: "contents" }}><span aria-hidden="true">/</span>{i.href ? <Link href={i.href}>{i.label}</Link> : <span aria-current="page">{i.label}</span>}</span>)}
    </nav>
  );
}

const watch = (id: string, start?: string) => `https://www.youtube.com/watch?v=${id}${start ? `&t=${toSeconds(start)}s` : ""}`;

/** With `chapter`, shows the part picked for that chapter; without, every use. */
export function VideoCard({ v, r, chapter }: { v: Video; r: Roadmap; chapter?: string }) {
  const uses = chapter ? v.uses.filter((u) => u.chapter === chapter) : v.uses;
  const first = uses[0];
  return (
    <article className="card video">
      <VideoThumb id={v.id} title={v.title} duration={toClock(v.seconds)} start={chapter && first?.start ? toSeconds(first.start) : undefined} end={chapter && first?.end ? toSeconds(first.end) : undefined} />
      <div className="video-text">
        <h3><a href={watch(v.id, chapter ? first?.start : undefined)} target="_blank" rel="noopener noreferrer">{v.title}</a></h3>
        <p className="mono-sm">{v.creator} · {toClock(v.seconds)} · {fmtDate(v.published)} · {levels[v.level]} · {v.language} · Free on YouTube</p>
        <Rich as="p" className="small" text={v.why} r={r} />
        <ul className="segments">
          {uses.map((u) => {
            const c = r.chapters.find((x) => x.slug === u.chapter)!;
            return (
              <li key={`${u.chapter}${u.start}${u.note}`}>
                <a href={watch(v.id, u.start)} target="_blank" rel="noopener noreferrer">{u.start ? `${u.start}${u.end ? `–${u.end}` : " onwards"}` : "Whole video"}</a> <Rich text={u.note} r={r} />
                {!chapter && <> <Link className="mono-sm" href={`${r.path}/chapters/${c.slug}`}>Chapter {c.n}</Link></>}
              </li>
            );
          })}
        </ul>
        {v.caution && <Rich as="p" className="caution" text={v.caution} r={r} />}
        <div className="actions">
          <label className="actions small" style={{ gap: "0.6rem" }}><TaskCheck id={`vid:${v.id}`} label={v.title} /> Watched</label>
          <BookmarkButton compact id={`vid:${v.id}`} mark={{ title: v.title, href: watch(v.id), kind: "Video" }} />
          <span className="mono-sm">Link checked {fmtDate(v.checked)}</span>
        </div>
      </div>
    </article>
  );
}

const kindNames = { docs: "Documentation", course: "Course", spec: "Specification", repo: "Code", article: "Article", tool: "Tool" };
export function ResourceItem({ x }: { x: Resource }) {
  return (
    <div style={{ display: "grid", gap: "0.2rem" }}>
      <span className="mono-sm">{kindNames[x.kind]} · {x.publisher}{x.free === false ? " · Paid" : x.kind === "course" ? " · Free" : ""}</span>
      <a href={x.url} target="_blank" rel="noopener noreferrer">{x.title} <ExternalLink size={13} style={{ display: "inline" }} aria-label="(opens in a new tab)" /></a>
      <p>{x.note}</p>
    </div>
  );
}
export { kindNames };

export function ProjectCard({ p, r }: { p: Project; r: Roadmap }) {
  return (
    <Link href={`${r.path}/projects/${p.slug}`} className="card card-lift project-card">
      <span className="mono-sm">Project {p.n} · {levels[p.level]} · {p.hours}</span>
      <h3 className="h3">{p.title}</h3>
      <p>{p.description}</p>
      <span className="mono-sm">{p.stack.slice(0, 4).join(" · ")}</span>
      <ProjectState slug={p.slug} steps={p.steps.length} />
    </Link>
  );
}

export async function InterviewItem({ q, r }: { q: InterviewQuestion; r: Roadmap }) {
  const c = r.chapters.find((x) => x.slug === q.chapter)!;
  const code = q.code ? await renderCode(q.code.trimEnd(), q.lang) : undefined;
  return (
    <details className="qa">
      <summary><Rich text={q.q} r={r} /><ChevronDown size={17} aria-hidden="true" /></summary>
      <div className="qa-body">
        <Rich as="p" text={q.answer} r={r} />
        {code && <div dangerouslySetInnerHTML={{ __html: code }} />}
        <div><span className="kicker">Why this answer works</span><Rich as="p" className="small" text={q.why} r={r} /></div>
        <div><span className="kicker">Likely follow-up</span><Rich as="p" className="small" text={q.follow} r={r} /></div>
        <p className="mono-sm">Covered in <Link href={`${r.path}/chapters/${c.slug}`}>chapter {c.n}: {c.title}</Link></p>
      </div>
    </details>
  );
}
