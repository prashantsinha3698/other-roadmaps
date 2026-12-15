"use client";

import { useState } from "react";
import Link from "@/components/Link";
import { X } from "lucide-react";
import { backupData, chapterDone, decodeBackup, emptyProgress, encodeBackup, mergeProgress, overall, phaseProgress, quizScore, weekProgress } from "@/lib/progress";
import { useRoadmap } from "./RoadmapProvider";

export function Stats() {
  const { outline: o, progress: p, ready } = useRoadmap();
  const all = overall(p, o);
  const n = (x: number) => (ready ? x : 0);
  const quizzes = o.chapters.filter((c) => p.done[`qz:${c.slug}`]);
  const right = quizzes.reduce((s, c) => s + quizScore(p.quiz[c.slug], c.quiz).right, 0), total = quizzes.reduce((s, c) => s + c.quiz.length, 0);
  const items: [string, string][] = [
    ["Overall", `${n(all.pct)}%`],
    ["Weeks", `${n(o.weeks.filter((w) => weekProgress(p, w).pct === 100).length)}/${o.weeks.length}`],
    ["Chapters", `${n(o.chapters.filter((c) => chapterDone(p, c.slug)).length)}/${o.chapters.length}`],
    ["Projects", `${n(o.projects.filter((x) => p.done[`pj:${x.slug}`]).length)}/${o.projects.length}`],
  ];
  return (
    <div className="stack">
      <dl className="stats">{items.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      <ul className="plain stack" style={{ gap: "0.75rem" }}>
        {o.phases.map((t, i) => { const pp = phaseProgress(p, o, i + 1); return <li key={t}><span className="small">Phase {i + 1}: {t} <span className="mono-sm">{n(pp.done)}/{pp.total}</span></span><span className="bar" aria-hidden="true"><i style={{ width: `${n(pp.pct)}%` }} /></span></li>; })}
      </ul>
      {ready && quizzes.length > 0 && <p className="small">Quizzes: {quizzes.length} of {o.chapters.length} finished, {right} of {total} questions right first time.</p>}
    </div>
  );
}

export function Bookmarks() {
  const { progress, ready, update } = useRoadmap();
  const marks = ready ? Object.entries(progress.marks).sort((a, b) => b[1].t - a[1].t) : [];
  if (!marks.length) return <p className="empty">No bookmarks yet. Use the bookmark button on any chapter, video or project.</p>;
  return (
    <ul className="rows">
      {marks.map(([id, m]) => (
        <li key={id} className="row" style={{ gridTemplateColumns: "5.5rem minmax(0, 1fr) auto" }}>
          <span className="mono-sm">{m.kind}</span>
          {m.href.startsWith("/") ? <Link href={m.href}><strong>{m.title}</strong></Link> : <a href={m.href} target="_blank" rel="noopener noreferrer"><strong>{m.title}</strong></a>}
          <button type="button" className="icon-btn" aria-label={`Remove bookmark: ${m.title}`} onClick={() => update((p) => { const marks = { ...p.marks }; delete marks[id]; return { ...p, marks }; })}><X size={15} aria-hidden="true" /></button>
        </li>
      ))}
    </ul>
  );
}

export function Backup() {
  const { outline: o, progress, ready, update } = useRoadmap();
  const [text, setText] = useState("");
  const [status, setStatus] = useState("");
  const [sure, setSure] = useState(false);

  const download = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(backupData(progress, o.slug), null, 2)], { type: "application/json" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: `${o.slug}-progress.json` });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setStatus("Backup file downloaded.");
  };
  const copy = async () => {
    const code = encodeBackup(progress, o.slug);
    try { await navigator.clipboard.writeText(code); setStatus("Code copied. Paste it here on your other device."); }
    catch { setText(code); setStatus("Couldn't reach the clipboard, so the code is in the box below. Copy it from there."); }
  };
  const restore = () => {
    const r = decodeBackup(text, o.slug);
    if (!r.ok) return setStatus(r.error);
    update((p) => mergeProgress(p, r.progress));
    setText("");
    setStatus("Restored. Anything already ticked here was kept.");
  };
  return (
    <div className="card pad stack">
      <p className="small">Progress is saved in this browser only, under <code className="mono">{o.storageKey}</code>. Clearing site data removes it, so keep a backup if it matters.</p>
      <div className="btn-row">
        <button type="button" className="btn" disabled={!ready} onClick={copy}>Copy a backup code</button>
        <button type="button" className="btn" disabled={!ready} onClick={download}>Download a file</button>
      </div>
      <div>
        <label className="kicker" htmlFor="restore">Restore from a code or the contents of a backup file</label>
        <textarea id="restore" className="field" value={text} spellCheck={false} onChange={(e) => setText(e.target.value)} />
      </div>
      <div className="btn-row">
        <button type="button" className="btn btn-primary" disabled={!text.trim()} onClick={restore}>Restore</button>
        {sure
          ? <><button type="button" className="btn" onClick={() => { update(() => emptyProgress()); setSure(false); setStatus("Progress for this roadmap cleared."); }}>Yes, clear it</button><button type="button" className="btn" onClick={() => setSure(false)}>Keep it</button></>
          : <button type="button" className="btn" onClick={() => { setSure(true); setStatus(`This clears ${o.short} only. Other roadmaps aren't touched.`); }}>Clear progress</button>}
      </div>
      <p className="status" role="status">{status}</p>
    </div>
  );
}
