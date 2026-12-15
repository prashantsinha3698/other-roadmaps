/**
 * Checks every outside link in roadmaps/, and that every video still exists and can be embedded.
 *
 *   npm run check:links                  everything
 *   npm run check:links -- agentic-ai    files whose path contains the text
 *
 * 404 and 410 fail the check. Other answers (403, 429, timeouts) are listed for a look by hand,
 * because some sites refuse automated requests. Internal links are checked when the content loads.
 */
import fs from "node:fs";
import { parse } from "yaml";

const only = process.argv.slice(2);
const files = fs.globSync("roadmaps/**/*.{md,yaml}").filter((f) => !only.length || only.some((o) => f.includes(o)));
// Our own pages don't exist before the first deployment, and example hosts never do.
const skip = /^https?:\/\/(localhost|127\.|[\w.-]*example\.(com|org|net)|prashantsinha\.dev\/roadmaps\/(?!salesforce)|github\.com\/(you|owner)\b)/;

const where = new Map<string, Set<string>>();
const add = (url: string, file: string) => { if (!skip.test(url)) where.set(url, (where.get(url) ?? new Set()).add(file)); };
const videos = new Map<string, string>();

for (const file of files) {
  const src = fs.readFileSync(file, "utf8");
  if (file.endsWith("videos.yaml")) {
    for (const v of parse(src) as { id: string; title: string }[]) videos.set(v.id, v.title);
    continue;
  }
  // Links in running text only: addresses inside code samples are often invented.
  const text = file.endsWith(".md") ? src.replace(/^```[\s\S]*?^```/gm, "").replace(/`[^`\n]*`/g, "") : src;
  for (const m of text.matchAll(/https?:\/\/[^\s"'<>\]]+/g)) add(m[0].replace(/[).,;:]+$/, (end) => (m[0].includes("(") ? end : "")), file);
}

type Answer = { url: string; status: string; bad: boolean; ok: boolean };
async function visit(url: string): Promise<Answer> {
  for (let attempt = 0; ; attempt++) {
    try {
      const r = await fetch(url, { redirect: "follow", signal: AbortSignal.timeout(20_000), headers: { "user-agent": "Mozilla/5.0 (link check)" } });
      await r.body?.cancel();
      if (r.status >= 500 && attempt === 0) continue;
      return { url, status: String(r.status), ok: r.ok, bad: r.status === 404 || r.status === 410 };
    } catch (e) {
      if (attempt === 0) continue;
      return { url, status: e instanceof Error ? e.name : "error", ok: false, bad: false };
    }
  }
}

async function pool<T, R>(items: T[], size: number, work: (item: T) => Promise<R>) {
  const out: R[] = [];
  let next = 0;
  await Promise.all(Array.from({ length: size }, async () => { while (next < items.length) { const i = next++; out[i] = await work(items[i]); } }));
  return out;
}

const pages = await pool([...where.keys()].sort(), 8, visit);
// YouTube answers 200 for a removed video's page, but its oEmbed address doesn't.
const clips = await pool([...videos.keys()], 4, async (id) => ({ id, ...(await visit(`https://www.youtube.com/oembed?format=json&url=https://www.youtube.com/watch?v=${id}`)) }));

const look = pages.filter((p) => !p.ok && !p.bad), bad = pages.filter((p) => p.bad), gone = clips.filter((c) => !c.ok);
console.log(`${pages.length} links: ${pages.filter((p) => p.ok).length} fine, ${bad.length} broken, ${look.length} to check by hand`);
console.log(`${clips.length} videos: ${clips.length - gone.length} available, ${gone.length} not`);
for (const p of look) console.log(`  look   ${p.status}  ${p.url}`);
for (const p of bad) console.log(`  BROKEN ${p.status}  ${p.url}\n         in ${[...where.get(p.url)!].join(", ")}`);
for (const c of gone) console.log(`  VIDEO  ${c.status}  ${c.id}  ${videos.get(c.id)}`);
if (bad.length || gone.length) process.exit(1);
