/** Markdown from roadmaps/ to HTML. Content is our own files, never user input; raw HTML in it is escaped anyway. */
import { Marked, type Tokens } from "marked";
import { createCssVariablesTheme, createHighlighter, type Highlighter } from "shiki";
import { renderFlow } from "./flow.ts";
import { resolveRef } from "./content.ts";

const LANGS = ["python", "typescript", "bash", "json", "yaml", "toml", "docker", "sql", "markdown", "http", "ini", "html", "hcl"];
const NAMES: Record<string, string> = { html: "HTML", hcl: "Terraform", text: "Output", bash: "Terminal", docker: "Dockerfile", python: "Python", typescript: "TypeScript", json: "JSON", yaml: "YAML", toml: "TOML", sql: "SQL", markdown: "Markdown", http: "HTTP", ini: "INI" };

let shiki: Promise<Highlighter> | undefined;
const highlighter = () => (shiki ??= createHighlighter({
  langs: LANGS,
  themes: [createCssVariablesTheme({ name: "site", variablePrefix: "--code-", fontStyle: true })],
}));

export const escapeHtml = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
export const slugify = (s: string) => s.toLowerCase().replace(/<[^>]+>|[`'’"]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/** Code block with a title bar and copy button. `info` is the fence text: `python title="app.py"`. */
export async function renderCode(code: string, info = "python") {
  const lang = info.split(/\s/)[0] || "text";
  const title = /title="([^"]+)"/.exec(info)?.[1];
  if (lang !== "text" && !LANGS.includes(lang)) throw new Error(`Unknown code language "${lang}"`);
  const html = lang === "text"
    ? `<pre tabindex="0"><code>${escapeHtml(code)}</code></pre>`
    : (await highlighter()).codeToHtml(code, { lang, theme: "site" });
  return `<div class="code${lang === "text" ? " code-out" : ""}"><div class="code-bar"><span>${escapeHtml(title ?? NAMES[lang])}</span>${lang === "text" ? "" : '<button type="button" data-copy>Copy</button>'}</div>${html}</div>`;
}

export type TocItem = { id: string; text: string };

export async function renderMarkdown(src: string, roadmap: string): Promise<{ html: string; toc: TocItem[]; words: number }> {
  const toc: TocItem[] = [];
  const blocks = new Map<Tokens.Code, string>();
  let flows = 0;
  const marked = new Marked({
    gfm: true,
    async: true,
    async walkTokens(token) {
      if (token.type !== "code") return;
      const t = token as Tokens.Code;
      const info = (t.lang ?? "").trim();
      if (info.startsWith("flow")) {
        const m = /^flow (LR|TB)(?: "([^"]*)")?$/.exec(info);
        if (!m) throw new Error(`Bad flow fence: ${info}`);
        blocks.set(t, renderFlow(t.text, m[1] as "LR" | "TB", m[2] ?? "", `${slugify(m[2] ?? "flow").slice(0, 24)}-${flows++}`));
      } else blocks.set(t, await renderCode(t.text, info || "text"));
    },
    renderer: {
      code(t) { return blocks.get(t)!; },
      html(t) { return /^<!--[\s\S]*-->\s*$/.test(t.text) ? "" : escapeHtml(t.text); },
      heading(t) {
        const html = this.parser.parseInline(t.tokens);
        const id = slugify(t.text);
        if (t.depth !== 2) return `<h${t.depth} id="${id}">${html}</h${t.depth}>\n`;
        toc.push({ id, text: t.text.replace(/`/g, "") });
        return `<h2 id="${id}"><a class="anchor" href="#${id}" aria-label="Link to this section">#</a>${html}</h2>\n`;
      },
      link(t) {
        const text = this.parser.parseInline(t.tokens);
        if (/^(chapter|project|guide):/.test(t.href)) return `<a href="/roadmaps${resolveRef(t.href, roadmap).href}">${text}</a>`;
        if (t.href.startsWith("#") || t.href.startsWith("/")) return `<a href="${t.href}">${text}</a>`;
        if (!/^https?:\/\//.test(t.href)) throw new Error(`Unsafe or relative link "${t.href}"`);
        return `<a href="${escapeHtml(t.href)}" target="_blank" rel="noopener noreferrer">${text}</a>`;
      },
      table(t) {
        const row = (cells: Tokens.TableCell[], tag: string) => `<tr>${cells.map((c) => `<${tag}>${this.parser.parseInline(c.tokens)}</${tag}>`).join("")}</tr>`;
        return `<div class="table" tabindex="0"><table><thead>${row(t.header, "th")}</thead><tbody>${t.rows.map((r) => row(r, "td")).join("")}</tbody></table></div>`;
      },
      blockquote(t) {
        const body = this.parser.parse(t.tokens);
        const m = /^<p>\[!(NOTE|TIP|WARNING)\]\s*(?:<br>)?/.exec(body);
        if (!m) return `<blockquote>${body}</blockquote>`;
        const name = { NOTE: "Note", TIP: "Tip", WARNING: "Watch out" }[m[1]]!;
        return `<aside class="callout callout-${m[1].toLowerCase()}"><strong>${name}</strong><p>${body.slice(m[0].length)}</aside>`;
      },
    },
  });
  const html = await marked.parse(src);
  const words = src.replace(/```[\s\S]*?```/g, " ").split(/\s+/).filter(Boolean).length;
  return { html, toc, words };
}

/** One line of Markdown (bold, code, links) for strings inside YAML. */
export function inline(src: string, roadmap: string): string {
  const marked = new Marked({
    renderer: {
      html(t) { return escapeHtml(t.text); },
      link(t) {
        const text = this.parser.parseInline(t.tokens);
        if (/^(chapter|project|guide):/.test(t.href)) return `<a href="/roadmaps${resolveRef(t.href, roadmap).href}">${text}</a>`;
        if (!/^https?:\/\//.test(t.href)) throw new Error(`Unsafe or relative link "${t.href}"`);
        return `<a href="${escapeHtml(t.href)}" target="_blank" rel="noopener noreferrer">${text}</a>`;
      },
    },
  });
  return marked.parseInline(src, { async: false });
}
