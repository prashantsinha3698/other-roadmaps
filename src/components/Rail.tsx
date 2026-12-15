"use client";

import { useEffect, useRef, useState } from "react";
import Link from "@/components/Link";
import { usePathname } from "next/navigation";
import { Award, BookOpen, Bookmark, Compass, FolderGit2, Home, Library, ListChecks, MessagesSquare, PanelLeft, Search, Video, X, type LucideIcon } from "lucide-react";
import { overall } from "@/lib/progress";
import { useRoadmap } from "./RoadmapProvider";

export type RailLink = { href: string; label: string; icon: string; count?: number };
const icons: Record<string, LucideIcon> = { home: Home, timeline: ListChecks, chapters: BookOpen, videos: Video, projects: FolderGit2, interview: MessagesSquare, certifications: Award, guide: Compass, resources: Library, search: Search, progress: Bookmark };

export default function Rail({ links, others }: { links: RailLink[]; others: { href: string; title: string; external?: boolean }[] }) {
  const { outline, progress, ready } = useRoadmap();
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const opener = useRef<HTMLButtonElement>(null), closer = useRef<HTMLButtonElement>(null);
  const [at, setAt] = useState(path);
  if (at !== path) { setAt(path); setOpen(false); }

  useEffect(() => {
    if (!open) return;
    const back = opener.current;
    closer.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = ""; window.removeEventListener("keydown", onKey); back?.focus({ preventScroll: true }); };
  }, [open]);

  const p = overall(progress, outline);
  const active = (href: string) => (href === outline.path ? path === href : path === href || path.startsWith(`${href}/`));

  return (
    <>
      <div className="rm-bar">
        <Link href={outline.path}>{outline.short}</Link>
        <button ref={opener} type="button" className="btn btn-sm" onClick={() => setOpen(true)} aria-expanded={open} aria-controls="rail"><PanelLeft size={15} aria-hidden="true" /> Contents</button>
      </div>
      {open && <button type="button" className="scrim" aria-label="Close contents" onClick={() => setOpen(false)} />}
      <aside id="rail" className={`rail${open ? " is-open" : ""}`} aria-label={`${outline.title} navigation`}>
        {open && <button ref={closer} type="button" className="icon-btn" style={{ justifySelf: "end", alignSelf: "flex-end" }} onClick={() => setOpen(false)} aria-label="Close contents"><X size={18} aria-hidden="true" /></button>}
        <Link href={outline.path} className="rail-title">
          <small>Roadmap</small>
          <strong>{outline.short}</strong>
        </Link>
        <nav aria-label="Roadmap">
          <ul>
            {links.map((l) => {
              const Icon = icons[l.icon] ?? BookOpen;
              return (
                <li key={l.href}>
                  <Link href={l.href} className="rail-link" aria-current={active(l.href) ? "page" : undefined}>
                    <Icon size={17} aria-hidden="true" /> {l.label}{l.count !== undefined && <i>{l.count}</i>}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <nav aria-label="Other roadmaps">
          <h2>Other roadmaps</h2>
          <ul>
            {others.map((o) => <li key={o.href}>{o.external ? <a href={o.href} className="rail-link">{o.title}</a> : <Link href={o.href} className="rail-link">{o.title}</Link>}</li>)}
          </ul>
        </nav>
        <Link href={`${outline.path}/progress`} className="rail-progress">
          <b>{ready ? p.pct : 0}%</b>
          <span className="bar" aria-hidden="true"><i style={{ width: `${ready ? p.pct : 0}%` }} /></span>
          <span>{ready ? p.done : 0} of {p.total} tasks done</span>
        </Link>
      </aside>
    </>
  );
}
