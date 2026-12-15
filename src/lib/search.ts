/** Search over a small static index. Every word must match somewhere; titles count most. */
export type Entry = { r: string; kind: string; title: string; href: string; text: string };
export type Hit = { entry: Entry; score: number; snippet: { t: string; hit: boolean }[] };

const words = (q: string) => q.toLowerCase().split(/[^a-z0-9_.+#-]+/).filter((w) => w.length > 1 || w === "r");

export function search(entries: Entry[], query: string): Hit[] {
  const terms = words(query);
  if (query.trim().length < 2 || !terms.length) return [];
  const phrase = query.trim().toLowerCase();
  const hits: Hit[] = [];
  for (const entry of entries) {
    const title = entry.title.toLowerCase(), text = entry.text.toLowerCase();
    let score = 0;
    for (const w of terms) {
      const inTitle = title.includes(w), at = text.indexOf(w);
      if (!inTitle && at < 0) { score = 0; break; }
      score += (inTitle ? (new RegExp(`\\b${w.replace(/[^a-z0-9]/g, "\\$&")}`).test(title) ? 12 : 6) : 0) + (at >= 0 ? 1 + Math.min(4, text.split(w).length - 1) : 0);
    }
    if (!score) continue;
    if (title.includes(phrase)) score += 20;
    if (entry.kind === "Chapter") score += 3;
    hits.push({ entry, score, snippet: snippet(entry.text, terms) });
  }
  return hits.sort((a, b) => b.score - a.score || a.entry.title.localeCompare(b.entry.title));
}

function snippet(text: string, terms: string[]) {
  const low = text.toLowerCase();
  const first = Math.min(...terms.map((w) => low.indexOf(w)).filter((i) => i >= 0), text.length);
  const from = first >= text.length ? 0 : Math.max(0, text.lastIndexOf(" ", first - 50) + 1);
  const cut = (from ? "… " : "") + text.slice(from, from + 170) + (text.length > from + 170 ? " …" : "");
  const re = new RegExp(`(${terms.map((w) => w.replace(/[^a-z0-9]/g, "\\$&")).join("|")})`, "ig");
  return cut.split(re).filter(Boolean).map((t) => ({ t, hit: terms.includes(t.toLowerCase()) }));
}
