/**
 * Diagrams from text, laid out at build time (dagre) and drawn as themed SVG.
 *
 *   ```flow LR "Caption shown under the figure"
 *   user[You] -> app*[Your app]: question
 *   app --> log~[Log file]
 *   ```
 *
 * id[Label] names a box; use "|" for a second line. After the id, * = accent, + = green, ~ = muted.
 * -> is solid, --> is dashed. Arrows can be chained: a -> b -> c. ": text" labels the arrow. Direction: LR or TB.
 */
import dagre from "@dagrejs/dagre";

type Node = { id: string; lines: string[]; tone: "" | "*" | "+" | "~" };
const CH = 7.3; // width of one mono character at 12.5px, rounded up
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export function parseFlow(src: string) {
  const nodes = new Map<string, Node>();
  const edges: { from: string; to: string; label: string; dashed: boolean }[] = [];
  const node = (token: string) => {
    const m = /^([\w-]+?)([*+~]?)(?:\[(.+)\])?$/.exec(token.trim());
    if (!m) throw new Error(`flow: cannot read "${token}"`);
    const [, id, tone, label] = m;
    const old = nodes.get(id);
    nodes.set(id, { id, lines: label ? label.split("|").map((s) => s.trim()) : old?.lines ?? [id], tone: (tone || old?.tone || "") as Node["tone"] });
    return id;
  };
  for (const raw of src.split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    // Boxes separated by arrows, any number of them; a label at the end belongs to the last arrow.
    const m = /^((?:\[[^\]]*\]|[^[:])+)(?::\s*(.+))?$/.exec(line);
    if (!m) throw new Error(`flow: cannot read "${line}"`);
    const parts = m[1].split(/\s*(-{1,2}>)\s*(?![^[]*\])/);
    let from = node(parts[0]);
    for (let i = 1; i < parts.length; i += 2) {
      const to = node(parts[i + 1]);
      edges.push({ from, to, label: i === parts.length - 2 ? (m[2] ?? "") : "", dashed: parts[i] === "-->" });
      from = to;
    }
  }
  return { nodes: [...nodes.values()], edges };
}

export function renderFlow(src: string, dir: "LR" | "TB", caption: string, uid: string) {
  const { nodes, edges } = parseFlow(src);
  const g = new dagre.graphlib.Graph({ multigraph: true });
  g.setGraph({ rankdir: dir, nodesep: 30, ranksep: dir === "LR" ? 46 : 40, edgesep: 18, marginx: 8, marginy: 10 });
  g.setDefaultEdgeLabel(() => ({}));
  for (const n of nodes) g.setNode(n.id, { width: Math.max(...n.lines.map((l) => l.length)) * CH + 30, height: 24 + n.lines.length * 17 });
  edges.forEach((e, i) => g.setEdge(e.from, e.to, e.label ? { width: e.label.length * 6.5 + 12, height: 18, labelpos: "c" } : {}, String(i)));
  dagre.layout(g);
  const { width = 0, height = 0 } = g.graph() as { width?: number; height?: number };
  const r = (n: number) => Math.round(n * 10) / 10;

  const lines = edges.map((e, i) => {
    const d = g.edge({ v: e.from, w: e.to, name: String(i) }) as { points: { x: number; y: number }[]; x?: number; y?: number };
    const p = d.points;
    // Smooth through the midpoints so bends are soft but ends stay on the boxes.
    let path = `M${r(p[0].x)} ${r(p[0].y)}`;
    for (let j = 1; j < p.length - 1; j++) path += ` Q${r(p[j].x)} ${r(p[j].y)} ${r((p[j].x + p[j + 1].x) / 2)} ${r((p[j].y + p[j + 1].y) / 2)}`;
    path += ` L${r(p[p.length - 1].x)} ${r(p[p.length - 1].y)}`;
    const w = e.label.length * 6.5 + 8;
    const label = e.label && d.x !== undefined
      ? `<rect class="f-bg" x="${r(d.x - w / 2)}" y="${r(d.y! - 8)}" width="${r(w)}" height="16"/><text class="f-muted" x="${r(d.x)}" y="${r(d.y! + 4)}" text-anchor="middle" font-size="11">${esc(e.label)}</text>` : "";
    return { path: `<path class="s-muted" d="${path}" fill="none" stroke-width="1.5"${e.dashed ? ' stroke-dasharray="4 4"' : ""} marker-end="url(#a-${uid})"/>`, label };
  });
  const boxes = nodes.map((n) => {
    const b = g.node(n.id) as { x: number; y: number; width: number; height: number };
    const x = r(b.x - b.width / 2), y = r(b.y - b.height / 2);
    const fill = { "": "f-bg", "*": "f-accent", "+": "f-green-wash", "~": "f-paper" }[n.tone];
    const stroke = { "": "s-ink", "*": "s-ink", "+": "s-green", "~": "s-muted" }[n.tone];
    const ink = n.tone === "*" ? "f-accent-ink" : "f-ink";
    const top = b.y - ((n.lines.length - 1) * 17) / 2 + 4;
    return `<rect class="f-shadow" x="${x + 3}" y="${y + 3}" width="${r(b.width)}" height="${b.height}"/>`
      + (n.tone === "+" ? `<rect class="f-bg" x="${x}" y="${y}" width="${r(b.width)}" height="${b.height}"/>` : "")
      + `<rect class="${fill} ${stroke}" x="${x}" y="${y}" width="${r(b.width)}" height="${b.height}" stroke-width="1.25"/>`
      + n.lines.map((l, i) => `<text class="${i ? (n.tone === "*" ? ink : "f-muted") : ink}" x="${r(b.x)}" y="${r(top + i * 17)}" text-anchor="middle" font-size="${i ? 11 : 12.5}" font-weight="${i ? 400 : 600}">${esc(l)}</text>`).join("");
  });
  const alt = edges.map((e) => {
    const name = (id: string) => nodes.find((n) => n.id === id)!.lines.join(" ");
    return `${name(e.from)} to ${name(e.to)}${e.label ? ` (${e.label})` : ""}`;
  }).join("; ");
  const W = r(width + 6), H = r(height + 6);
  return `<figure class="figure"><div class="figure-media" tabindex="0" role="group" aria-label="Diagram${caption ? `: ${esc(caption)}` : ""}"><svg viewBox="0 0 ${W} ${H}" style="max-width:${Math.round(W)}px;min-width:${Math.min(Math.round(W * 0.82), 620)}px" role="img" aria-label="${esc(alt)}"><defs><marker id="a-${uid}" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="f-muted" d="M0 0L8 4L0 8z"/></marker></defs>${lines.map((l) => l.path).join("")}${boxes.join("")}${lines.map((l) => l.label).join("")}</svg></div>${caption ? `<figcaption>${esc(caption)}</figcaption>` : ""}</figure>`;
}
