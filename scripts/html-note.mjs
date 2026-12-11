#!/usr/bin/env node
/*
 * Publish a standalone HTML page (e.g. a 双栏精读 annotated reading built in
 * ~/reading/<name>/) as a paper note of its own.
 *
 *   npm run html-note -- <slug> "<path/to/page.html>"
 *
 * The page is copied to public/paper-reading/<slug>/index.html and served at
 * /paper-reading/<slug>/. A small "back to the site" bar is injected so the
 * page is never a dead end; the source file itself is left untouched, so
 * re-run this command after every change to the source.
 *
 * The note src/content/paper-reading/<slug>.mdx must exist with
 * `format: "html"` and an empty body (frontmatter only); the build fails
 * otherwise (src/lib/content.ts, checkHtmlNote).
 */
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";

const [slug, source] = process.argv.slice(2);
if (!slug || !source) {
  console.error('usage: npm run html-note -- <slug> "<path/to/page.html>"');
  process.exit(1);
}
const note = path.join("src", "content", "paper-reading", `${slug}.mdx`);
if (!existsSync(note)) {
  console.error(`no paper note named ${slug} in src/content/paper-reading/`);
  process.exit(1);
}
if (!/^format:\s*["']?html["']?\s*$/m.test(readFileSync(note, "utf8"))) {
  console.error(`${note} needs \`format: "html"\` in its frontmatter`);
  process.exit(1);
}
if (!existsSync(source)) {
  console.error(`source not found: ${source}`);
  process.exit(1);
}

let html = readFileSync(source, "utf8");

// Relative links keep working if the site's base path ever changes:
// the page lives at <base>paper-reading/<slug>/.
const nav = `<nav class="yw-back" aria-label="Site"><a href="../">← Reading notes</a><a href="../../">Yongzhe (Ryan) Wang</a></nav>`;
const style = `<!-- injected by scripts/html-note.mjs -->
<link rel="icon" href="../../favicon.svg" type="image/svg+xml">
<style>
.yw-back{display:flex;flex-wrap:wrap;gap:.2rem 1.1rem;margin:0 0 12px;font:500 13px/1.6 system-ui,-apple-system,"Segoe UI",sans-serif}
.yw-back a{color:inherit;opacity:.85;text-decoration:none;border-bottom:1px solid transparent;transition:opacity .15s,border-color .15s}
.yw-back a:hover{opacity:1;border-bottom-color:currentColor}
.yw-back a:focus-visible{opacity:1;outline:2px solid currentColor;outline-offset:3px;border-radius:2px}
.yw-back--bar{margin:0;padding:10px 20px;background:#fff;color:#333;border-bottom:1px solid #e5e5e5}
@media print{.yw-back{display:none}}
</style>
`;

if (!html.includes("</head>")) {
  console.error("source has no </head>; is it a full HTML document?");
  process.exit(1);
}
html = html.replace("</head>", `${style}</head>`);

// Prefer the page's own header band (the 双栏精读 template); otherwise put
// a plain bar at the very top of the body.
if (html.includes('<div class="top-in">')) {
  html = html.replace('<div class="top-in">', `<div class="top-in">${nav}`);
} else {
  html = html.replace(/<body[^>]*>/, (body) => `${body}${nav.replace('class="yw-back"', 'class="yw-back yw-back--bar"')}`);
}

const dir = path.join("public", "paper-reading", slug);
mkdirSync(dir, { recursive: true });
const target = path.join(dir, "index.html");
writeFileSync(target, html);
console.log(`wrote ${target} (${(statSync(target).size / 1e6).toFixed(1)} MB) from ${source}`);
