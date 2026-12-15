import assert from "node:assert/strict";
import { test } from "node:test";
import { parseFlow, renderFlow } from "../src/lib/flow.ts";
import { search, type Entry } from "../src/lib/search.ts";

const entries: Entry[] = [
  { r: "a", kind: "Chapter", title: "Tool calling", href: "/a", text: "Schemas, retries and permissions." },
  { r: "a", kind: "Term", title: "Retry", href: "/b", text: "Trying again after an error, such as 429. C++ and .env work too." },
  { r: "a", kind: "Video", title: "Agents", href: "/c", text: "A talk that mentions tool calling once." },
];

test("titles count more than text, and every word has to match", () => {
  assert.deepEqual(search(entries, "tool calling").map((h) => h.entry.href), ["/a", "/c"]);
  assert.deepEqual(search(entries, "tool banana"), []);
});

test("short, empty and odd input is harmless", () => {
  for (const q of ["", " ", "a", "(", "[a-", "\\", "***"]) assert.deepEqual(search(entries, q), []);
  assert.equal(search(entries, "c++")[0].entry.href, "/b");
});

test("the snippet marks the hit", () => {
  assert.ok(search(entries, "retries")[0].snippet.some((s) => s.hit && s.t === "retries"));
});

test("a diagram has its labels, a caption, and escapes text", () => {
  const src = "a*[Start|here] -> b[<b>End</b>]: yes\nb --> a";
  assert.equal(parseFlow(src).nodes.length, 2);
  const svg = renderFlow(src, "LR", "From start to end", "t1");
  assert.match(svg, /Start/); assert.match(svg, /From start to end/);
  assert.doesNotMatch(svg, /<b>End/);
});

test("arrows can be chained, and the label belongs to the last one", () => {
  const { nodes, edges } = parseFlow("a[One|10:30] -> b*[Two] --> c[Three]: no\nc -> a");
  assert.deepEqual(nodes.map((n) => [n.id, n.tone, n.lines.length]), [["a", "", 2], ["b", "*", 1], ["c", "", 1]]);
  assert.deepEqual(edges, [{ from: "a", to: "b", label: "", dashed: false }, { from: "b", to: "c", label: "no", dashed: true }, { from: "c", to: "a", label: "", dashed: false }]);
  assert.throws(() => parseFlow("a[One -> b"));
});
