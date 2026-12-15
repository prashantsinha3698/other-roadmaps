/**
 * Runs or type-checks the code samples in roadmaps/.
 *
 *   npm run check:code                       everything
 *   npm run check:code -- python-developer   one roadmap
 *   npm run check:code -- files-apis         files whose path contains the text
 *
 * Fences: ```python title="x.py" run    runs it, compares with the ```text block that follows
 *         ```python title="test_x.py" test   runs pytest on it
 *         ```python title="x.py" check  compiles it and type-checks it with pyright
 *         ```typescript title="x.ts" check   type-checks it with tsc (needs .lab/ts)
 * Set up once: python3 -m venv .lab && .lab/bin/pip install -r tools/lab-requirements.txt
 * It runs our own content on your machine, in a temporary folder, with no API keys in the environment.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const lab = path.resolve(process.env.LAB ?? ".lab");
const python = path.join(lab, "bin/python");
const only = process.argv.slice(2);
if (!fs.existsSync(python)) { console.error(`No Python at ${python}. See the top of tools/check-code.ts.`); process.exit(1); }

const env = { PATH: `${lab}/bin:/usr/bin:/bin`, HOME: os.tmpdir(), PYTHONDONTWRITEBYTECODE: "1", PYTHONIOENCODING: "utf-8", LANG: "en_US.UTF-8" };
const files = fs.globSync("roadmaps/*/{chapters,projects,guides}/*.md").filter((f) => !only.length || only.some((o) => f.includes(o))).sort();
const norm = (s: string) => s.replace(/[ \t]+$/gm, "").trim();
let ran = 0, checked = 0, tested = 0;
const bad: string[] = [];

for (const file of files) {
  const src = fs.readFileSync(file, "utf8");
  const blocks = [...src.matchAll(/^```(\S+)([^\n]*)\n([\s\S]*?)^```[ \t]*$/gm)].map((m) => ({
    lang: m[1], info: m[2], code: m[3], line: src.slice(0, m.index).split("\n").length,
    title: /title="([^"]+)"/.exec(m[2])?.[1], flag: /\b(run|test|check)\s*$/.exec(m[2].replace(/title="[^"]*"/, ""))?.[1],
  }));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sample-"));
  const toCheck: { name: string; line: number }[] = [], ts: { name: string; line: number }[] = [];
  blocks.forEach((b, i) => {
    if (!["python", "typescript", "json", "toml"].includes(b.lang) || (!b.flag && !b.title)) return;
    const name = b.title ?? `block_${i}.${b.lang === "python" ? "py" : "ts"}`;
    const full = path.join(dir, name);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, b.code);
    const fail = (msg: string) => bad.push(`${file}:${b.line} ${name}\n${msg.trim().split("\n").slice(-25).map((l) => "    " + l).join("\n")}`);
    if (b.flag === "check") { (b.lang === "python" ? toCheck : ts).push({ name, line: b.line }); return; }
    if (b.lang !== "python" || !b.flag) return;
    const r = spawnSync(python, b.flag === "test" ? ["-m", "pytest", "-q", "-p", "no:cacheprovider", name] : [name], { cwd: dir, env: { ...env, PYTHONPATH: dir } as unknown as NodeJS.ProcessEnv, encoding: "utf8", timeout: 90_000 });
    if (r.status !== 0) { fail(`${r.stdout}\n${r.stderr}`); return; }
    if (b.flag === "test") { tested++; return; }
    ran++;
    const next = blocks[i + 1];
    if (next?.lang === "text" && !/no-compare/.test(next.info) && norm(next.code) !== norm(r.stdout)) fail(`expected:\n${next.code}\ngot:\n${r.stdout}`);
  });
  if (toCheck.length) {
    const r = spawnSync(python, ["-m", "pyright", "--pythonpath", python, "--outputjson", ...toCheck.map((c) => c.name)], { cwd: dir, env: { ...process.env, ...env, HOME: os.homedir(), PATH: `${lab}/bin:${process.env.PATH}` }, encoding: "utf8", timeout: 240_000 });
    try {
      const out = JSON.parse(r.stdout) as { generalDiagnostics: { file: string; severity: string; message: string; range: { start: { line: number } } }[] };
      for (const d of out.generalDiagnostics.filter((x) => x.severity === "error")) bad.push(`${file} ${path.basename(d.file)}:${d.range.start.line + 1} ${d.message}`);
      checked += toCheck.length;
    } catch { bad.push(`${file}: pyright failed\n${r.stdout}${r.stderr}`); }
  }
  if (ts.length) {
    const tsDir = path.join(lab, "ts");
    if (!fs.existsSync(path.join(tsDir, "node_modules"))) bad.push(`${file}: TypeScript samples need ${tsDir} (npm install there first)`);
    else {
      const tmp = fs.mkdtempSync(path.join(tsDir, "s-"));
      ts.forEach((t) => { const to = path.join(tmp, t.name); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(path.join(dir, t.name), to); });
      const r = spawnSync("npx", ["tsc", "--noEmit", "--strict", "--skipLibCheck", "--target", "es2022", "--module", "nodenext", "--moduleResolution", "nodenext", "--types", "node", ...ts.map((t) => path.join(tmp, t.name))], { cwd: tsDir, encoding: "utf8" });
      if (r.status !== 0) bad.push(`${file}\n${r.stdout}`); else checked += ts.length;
      fs.rmSync(tmp, { recursive: true });
    }
  }
  fs.rmSync(dir, { recursive: true, force: true });
}
console.log(`${files.length} files: ${ran} samples run, ${tested} test files passed, ${checked} type-checked, ${bad.length} problems`);
if (bad.length) { console.log("\n" + bad.join("\n\n")); process.exit(1); }
