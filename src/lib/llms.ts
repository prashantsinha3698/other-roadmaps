/** Plain-text versions of a roadmap for AI assistants (format: https://llmstxt.org). */
import { resolveRef, type Roadmap } from "./content.ts";
import { publicUrl } from "./site.ts";

const intro = (r: Roadmap) => [`> ${r.description}`, "", `By Prashant Sinha. Free. ${r.weeksNote}. Last checked ${r.checked}.`, ""];

/** The index: what there is, with links. */
export function llmsTxt(r: Roadmap) {
  const line = (path: string, title: string, text: string) => `- [${title}](${publicUrl(path)}): ${text}`;
  return [
    `# ${r.title}`, "", ...intro(r),
    "## Chapters", "", ...r.chapters.map((c) => line(`${r.path}/chapters/${c.slug}`, c.title, c.description)), "",
    "## Projects", "", ...r.projects.map((p) => line(`${r.path}/projects/${p.slug}`, p.title, p.description)), "",
    "## More", "",
    line(`${r.path}/timeline`, "Week by week", `${r.weeks.length} weeks of tasks`),
    line(`${r.path}/interview`, "Interview practice", `${r.interview.length} questions`),
    ...(r.certifications ? [line(`${r.path}/certifications`, "Certifications", r.certifications.exams.map((e) => e.name).join("; "))] : []),
    ...r.guides.map((g) => line(`${r.path}/guides/${g.slug}`, g.title, g.description)), "",
    "## Optional", "",
    line(`${r.path}/llms-full.txt`, "Full text", "Every week, article, project, interview question and exam guide in one file"), "",
  ].join("\n");
}

/** Everything in one file. Links become absolute, and editor notes are left out. */
export function llmsFullTxt(r: Roadmap) {
  const md = (s: string) => s
    .replace(/<!--[\s\S]*?-->\n*/g, "")
    .replace(/\]\(((?:chapter|project|guide):[^)\s]+)\)/g, (_, ref: string) => `](${publicUrl(resolveRef(ref, r.slug).href)})`)
    .replace(/\]\(\//g, `](${new URL(publicUrl("/")).origin}/`);
  const list = (items: string[]) => items.map((i) => `- ${md(i)}`);
  const page = (title: string, path: string, body: string[]) => ["---", "", `# ${title}`, "", `URL: ${publicUrl(path)}`, "", ...body, ""];
  return [
    `# ${r.title}: full text`, "", ...intro(r), `Index: ${publicUrl(`${r.path}/llms.txt`)}`, "",
    ...page("Week by week", `${r.path}/timeline`, r.weeks.flatMap((w) => [
      `## Week ${w.n}: ${w.title}`, "", `Time: ${w.hours}. Topics: ${w.topics.join(", ")}.`, "", ...list(w.objectives), "", `Done when: ${md(w.done)}`, "",
    ])),
    ...r.chapters.flatMap((c) => page(`Chapter ${c.n}: ${c.title}`, `${r.path}/chapters/${c.slug}`, [c.description, "", md(c.body)])),
    ...r.guides.flatMap((g) => page(g.title, `${r.path}/guides/${g.slug}`, [g.description, "", md(g.body)])),
    ...r.projects.flatMap((p) => page(`Project ${p.n}: ${p.title}`, `${r.path}/projects/${p.slug}`, [
      p.description, "", md(p.problem), "", `Level: ${p.level}. Time: ${p.hours}. Stack: ${p.stack.join(", ")}.`, "",
      "## Requirements", "", ...list(p.requirements), "",
      "## Steps", "", ...p.steps.map((s, i) => `${i + 1}. ${s.title}: ${md(s.text)}`), "",
      "## Tests", "", ...list(p.tests), "", "## Result", "", md(p.result),
    ])),
    ...page("Interview practice", `${r.path}/interview`, r.interview.flatMap((q) => [
      `## ${q.q}`, "", md(q.answer), "", ...(q.code ? [`\`\`\`${q.lang}`, q.code.trimEnd(), "```", ""] : []), `Follow-up: ${md(q.follow)}`, "",
    ])),
    ...(r.certifications ? page("Certifications", `${r.path}/certifications`, [
      md(r.certifications.intro), "", `Independent study help, not made or approved by ${r.certifications.by}.`, "", ...list(r.certifications.eligibility), "",
      ...r.certifications.exams.flatMap((e) => [
        `## ${e.name} (${e.code})`, "", `For: ${md(e.who)}`, "", `Status: ${e.status}. Format: ${e.format}. Price: ${e.price}. Official page: ${e.register}`, "",
        ...list(e.domains.map((d) => `${d.weight}% ${d.name}: ${d.note}`)), "",
      ]),
      ...(r.certifications.others.length ? ["## More exams", "", ...list(r.certifications.others.map((o) => `[${o.name}](${o.url}): ${o.who} ${o.facts}`))] : []),
    ]) : []),
  ].join("\n");
}

export const textResponse = (body: string) => new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
