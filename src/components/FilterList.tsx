"use client";

import { useEffect, useState, type ReactNode } from "react";

export type Facet = { name: string; label: string; options: { value: string; label: string }[]; select?: boolean };
export type FilterItem = { id: string; facets: Record<string, string[]>; node: ReactNode };

/** Any list with filters above it. Everything is in the static HTML; filtering only hides. ?name=value presets one. */
export default function FilterList({ facets, items, noun, className }: { facets: Facet[]; items: FilterItem[]; noun: [string, string]; className?: string }) {
  const [on, setOn] = useState<Record<string, string>>({});
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    const preset = Object.fromEntries(facets.flatMap((f) => { const v = q.get(f.name); return v && f.options.some((o) => o.value === v) ? [[f.name, v]] : []; }));
    // The URL is only known in the browser, so this can't be part of the first render.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (Object.keys(preset).length) setOn(preset);
  }, [facets]);

  const set = (name: string, value: string) => setOn((s) => ({ ...s, [name]: s[name] === value ? "" : value }));
  const shown = (i: FilterItem) => facets.every((f) => !on[f.name] || i.facets[f.name]?.includes(on[f.name]));
  const n = items.filter(shown).length;
  const any = facets.some((f) => on[f.name]);

  return (
    <div>
      <div className="filters">
        {facets.filter((f) => f.options.length > 1).map((f) => (
          <div className="filter-row" key={f.name} role="group" aria-label={f.label}>
            <span>{f.label}</span>
            {f.select ? (
              <select className="select" aria-label={f.label} value={on[f.name] ?? ""} onChange={(e) => setOn((s) => ({ ...s, [f.name]: e.target.value }))}>
                <option value="">All</option>
                {f.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            ) : f.options.map((o) => <button key={o.value} type="button" className="chip" aria-pressed={on[f.name] === o.value} onClick={() => set(f.name, o.value)}>{o.label}</button>)}
          </div>
        ))}
        <p className="count" aria-live="polite">{n} {n === 1 ? noun[0] : noun[1]}{any && <> · <button type="button" style={{ textDecoration: "underline" }} onClick={() => setOn({})}>Clear filters</button></>}</p>
      </div>
      <h2 className="sr-only">All {noun[1]}</h2>
      <ul className={`plain ${className ?? "stack"}`}>
        {items.map((i) => <li key={i.id} hidden={!shown(i)}>{i.node}</li>)}
      </ul>
      {n === 0 && <p className="empty">Nothing matches those filters.</p>}
    </div>
  );
}
