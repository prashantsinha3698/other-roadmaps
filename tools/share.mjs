/**
 * Draws the link preview (Open Graph image, 1200x630) of each roadmap with headless Chrome,
 * as public/<roadmap>/share.png.
 *
 *   npm run share            only images older than their roadmap.yaml
 *   npm run share -- --all   all of them (after changing share-card.html)
 *
 * Needs Google Chrome (set CHROME if it isn't in the usual macOS place) and the network, for fonts.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parse } from "yaml";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CHROME = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const TEMPLATE = pathToFileURL(path.join(ROOT, "tools/share-card.html"));

for (const src of fs.globSync("roadmaps/*/roadmap.yaml", { cwd: ROOT })) {
  const slug = path.basename(path.dirname(src));
  const meta = parse(fs.readFileSync(path.join(ROOT, src), "utf8"));
  const out = path.join(ROOT, "public", slug, "share.png");
  if (!process.argv.includes("--all") && fs.existsSync(out) && fs.statSync(out).mtimeMs >= fs.statSync(path.join(ROOT, src)).mtimeMs) { console.log("up to date", slug); continue; }
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const card = { k: "Free roadmap", h: meta.short, p: meta.description, u: `prashantsinha.dev/roadmaps/${slug}`, b: meta.weeksNote };
  execFileSync(CHROME, ["--headless=new", "--hide-scrollbars", "--virtual-time-budget=6000", "--window-size=1200,630", `--screenshot=${out}`, `${TEMPLATE}#${encodeURIComponent(JSON.stringify(card))}`], { stdio: "ignore", timeout: 60_000 });
  console.log("drew", path.relative(ROOT, out));
}
