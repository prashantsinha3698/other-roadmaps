"use client";

import { useEffect, useState } from "react";
import type { TocItem } from "@/lib/markdown";

/** "On this page" list; highlights the section being read. */
export default function Toc({ items }: { items: TocItem[] }) {
  const [active, setActive] = useState(items[0]?.id ?? "");
  useEffect(() => {
    const headings = items.map((t) => document.getElementById(t.id)).filter((el): el is HTMLElement => Boolean(el));
    if (!headings.length) return;
    const onScroll = () => {
      const line = window.innerHeight * 0.35;
      let current = headings[0].id;
      for (const h of headings) if (h.getBoundingClientRect().top <= line) current = h.id;
      setActive(current);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [items]);
  return (
    <nav className="toc" aria-label="On this page">
      <ol>
        {items.map((t, i) => (
          <li key={t.id}><a href={`#${t.id}`} aria-current={active === t.id ? "location" : undefined}><span className="toc-n">{String(i + 1).padStart(2, "0")}</span><span>{t.text}</span></a></li>
        ))}
      </ol>
    </nav>
  );
}
