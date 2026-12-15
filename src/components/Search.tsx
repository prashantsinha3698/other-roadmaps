"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { search, type Entry } from "@/lib/search";

type Source = { slug: string; title: string };

export default function Search({ here, sources }: { here: string; sources: Source[] }) {
  const [q, setQ] = useState("");
  const [scope, setScope] = useState<"here" | "all">("here");
  const [kind, setKind] = useState("");
  const [index, setIndex] = useState<Record<string, Entry[]>>({});
  const [failed, setFailed] = useState(false);
  const asked = useRef(new Set<string>());
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    input.current?.focus();
    const start = new URLSearchParams(location.search).get("q");
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the URL is only known in the browser
    if (start) setQ(start);
  }, []);

  const wanted = scope === "all" ? sources.map((s) => s.slug) : [here];
  const key = wanted.join();
  useEffect(() => {
    for (const slug of key.split(",")) {
      if (asked.current.has(slug)) continue;
      asked.current.add(slug);
      fetch(`/roadmaps/${slug}/search.json`).then((r) => (r.ok ? r.json() : Promise.reject(new Error())))
        .then((d: Entry[]) => setIndex((x) => ({ ...x, [slug]: d })))
        .catch(() => { asked.current.delete(slug); setFailed(true); });
    }
  }, [key]);

  const all = useMemo(() => key.split(",").flatMap((s) => index[s] ?? []), [index, key]);
  const hits = useMemo(() => search(all, q), [all, q]);
  const kinds = [...new Set(hits.map((h) => h.entry.kind))];
  const active = kinds.includes(kind) ? kind : "";
  const shown = hits.filter((h) => !active || h.entry.kind === active).slice(0, 40);
  const loading = key.split(",").some((s) => !index[s]) && !failed;

  return (
    <div className="stack">
      <form role="search" onSubmit={(e) => e.preventDefault()}>
        <label className="kicker" htmlFor="q">Search chapters, videos, projects, questions and terms</label>
        <input id="q" ref={input} className="field" type="search" value={q} autoComplete="off" spellCheck={false} placeholder="Try: tool use" onChange={(e) => setQ(e.target.value)} />
      </form>
      <div className="filter-row" role="group" aria-label="Where to search">
        <button type="button" className="chip" aria-pressed={scope === "here"} onClick={() => setScope("here")}>This roadmap</button>
        <button type="button" className="chip" aria-pressed={scope === "all"} onClick={() => setScope("all")}>All roadmaps</button>
      </div>
      {q.trim().length > 1 && kinds.length > 1 && (
        <div className="filter-row" role="group" aria-label="Type">
          {kinds.map((k) => <button key={k} type="button" className="chip" aria-pressed={active === k} onClick={() => setKind(active === k ? "" : k)}>{k}</button>)}
        </div>
      )}
      <p className="count" aria-live="polite">{failed ? "The search index didn't load. Check your connection and reload." : loading ? "Loading…" : q.trim().length < 2 ? `${all.length} things to search` : `${hits.length} ${hits.length === 1 ? "result" : "results"}`}</p>
      {q.trim().length > 1 && !loading && (shown.length ? (
        <ul className="results">
          {shown.map(({ entry: e, snippet }) => (
            <li key={`${e.r}${e.href}${e.title}`}>
              <a href={e.href.startsWith("/") ? `/roadmaps${e.href}` : e.href} {...(e.href.startsWith("/") ? {} : { target: "_blank", rel: "noopener noreferrer" })}>
                <span className="mono-sm">{e.kind}{scope === "all" && ` · ${sources.find((s) => s.slug === e.r)?.title}`}</span>
                <strong>{e.title}</strong>
                <span className="small">{snippet.map((s, i) => (s.hit ? <mark key={i}>{s.t}</mark> : s.t))}</span>
              </a>
            </li>
          ))}
        </ul>
      ) : <p className="empty">No results. Try fewer or shorter words{scope === "here" && ", or search all roadmaps"}.</p>)}
    </div>
  );
}
