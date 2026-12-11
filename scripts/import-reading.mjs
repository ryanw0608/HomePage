#!/usr/bin/env node
/*
 * Import a generated paper-reading page (the single-file HTML built under
 * ~/reading/<paper>/) into the site:
 *
 *   npm run import-reading -- <slug> "<path/to/page.html>"
 *
 * The page's own chrome (header band, fonts, colours, script) is dropped;
 * the site renders the content with its own header, footer, theme and
 * fonts (src/layouts/ReadingLayout.astro + src/styles/reading.css). What
 * the import keeps and rewrites:
 *
 * - the <main class="wrap"> content -> src/readings/<slug>/page.html
 * - header text, section nav and legend -> src/readings/<slug>/meta.json
 * - every formula is re-rendered from its TeX source with the site's own
 *   KaTeX, so it matches the KaTeX CSS the site ships (no CDN)
 * - base64 images -> public/paper-reading/<slug>/img/<hash>.<ext>, lazy
 * - English original text is marked lang="en"; header cells of a table's
 *   <thead> get scope="col"
 *
 * Safety: the content is third-party text run through a generator and goes
 * into the page with set:html, so the import is strict (rules shared with
 * the build check, src/lib/schema/reading-html.mjs):
 * - only allowlisted elements; anything else stops the import and names
 *   the element (to allow one, see the note in reading-html.mjs);
 * - <script>, <style> and <link> are dropped, on* attributes and HTML
 *   comments removed;
 * - links must be #anchors, http(s): or mailto:; references outside <a>
 *   must be #anchors; url() only to a local #id;
 * - images must be embedded (base64) PNG, JPEG, WebP or GIF in the source
 *   page (not SVG: an SVG image is a document of its own); any other src,
 *   including http(s), stops the import;
 * - "<" and ">" inside attribute values are written as character
 *   references, the form the build check accepts.
 *
 * The note src/content/paper-reading/<slug>.mdx must exist with
 * `format: "html"` and no body. Re-run after every regeneration of the
 * source page; the source file itself is never modified.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

import { fromHtml } from "hast-util-from-html";
import { toHtml } from "hast-util-to-html";
import katex from "katex";
import { CONTINUE, EXIT, SKIP, visit } from "unist-util-visit";

import { READING_ELEMENTS, readingHtmlProblems } from "../src/lib/schema/reading-html.mjs";
import { SLUG_RE } from "../src/lib/templates.mjs";

function fail(message) {
  console.error(`import-reading: ${message}`);
  process.exit(1);
}

// Repository paths are resolved from this file, so the script works from
// any directory; the source path is taken relative to where it is run.
const ROOT = fileURLToPath(new URL("..", import.meta.url));

const [slug, source] = process.argv.slice(2);
if (!slug || !source) fail('usage: npm run import-reading -- <slug> "<path/to/page.html>"');
// The slug becomes a directory that is deleted and rewritten below.
if (!SLUG_RE.test(slug)) fail(`slug must be lower-case words joined by hyphens (got ${JSON.stringify(slug)})`);

const notePath = path.join(ROOT, "src", "content", "paper-reading", `${slug}.mdx`);
if (!existsSync(notePath)) fail(`no paper note named ${slug} in src/content/paper-reading/`);
const notePathShown = path.relative(ROOT, notePath);
const note = readFileSync(notePath, "utf8");
if (!/^format:\s*["']?html["']?\s*$/m.test(note)) fail(`${notePathShown} needs \`format: "html"\` in its frontmatter`);
if (!existsSync(source)) fail(`source not found: ${source}`);

// ---------- helpers ----------
const classesOf = (node) => (node.type === "element" ? (node.properties?.className ?? []) : []);
const hasClass = (node, name) => classesOf(node).includes(name);

function findFirst(root, test) {
  let hit;
  visit(root, "element", (node) => {
    if (test(node)) {
      hit = node;
      return EXIT;
    }
    return CONTINUE;
  });
  return hit;
}

function findAll(root, test) {
  const hits = [];
  visit(root, "element", (node) => {
    if (test(node)) hits.push(node);
  });
  return hits;
}

function textOf(node) {
  if (!node) return "";
  if (node.type === "text") return node.value;
  return (node.children ?? []).map(textOf).join("");
}

const squash = (value) => value.replace(/\s+/g, " ").trim();

// ---------- parse and locate the template's parts ----------
const tree = fromHtml(readFileSync(source, "utf8"));
const header = findFirst(tree, (n) => n.tagName === "header" && hasClass(n, "top"));
const nav = findFirst(tree, (n) => n.tagName === "nav" && hasClass(n, "toc"));
const main = findFirst(tree, (n) => n.tagName === "main" && hasClass(n, "wrap"));
const legend = findFirst(tree, (n) => n.properties?.id === "legend");
if (!header || !nav || !main) {
  fail("unexpected page structure: expected <header class=\"top\">, <nav class=\"toc\"> and <main class=\"wrap\"> (has the reading template changed?)");
}

const title = squash(textOf(findFirst(header, (n) => n.tagName === "h1")));
const kicker = squash(textOf(findFirst(header, (n) => hasClass(n, "kicker"))));
const byline = squash(textOf(findFirst(header, (n) => hasClass(n, "meta"))));

const toc = findAll(nav, (n) => n.tagName === "a" && String(n.properties?.href ?? "").startsWith("#")).map((a) => {
  const num = findFirst(a, (n) => hasClass(n, "n"));
  const n = squash(textOf(num));
  const label = squash(textOf({ type: "root", children: a.children.filter((child) => child !== num) }));
  return { href: String(a.properties.href), n, label };
});
if (toc.length === 0) fail("the section nav has no links");

const legendItems = legend
  ? findAll(legend, (n) => hasClass(n, "lg-item")).map((item) => {
      const spans = item.children.filter((child) => child.type === "element");
      return {
        className: classesOf(spans[0]).join(" "),
        label: squash(textOf(spans[0])),
        description: squash(textOf(spans[1]))
      };
    })
  : [];

// ---------- rewrite the content ----------
// Images are written only after every check has passed (see "write").
const imgDir = path.join(ROOT, "public", "paper-reading", slug, "img");
const imageFiles = new Map();

// Raster types only. SVG is left out on purpose: as a file it is a document
// of its own, and the build check accepts only these four extensions.
const mimeExt = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif" };
const englishClasses = new Set(["en", "sec-en", "suben"]);
const formulaErrors = [];
let formulas = 0;
let images = 0;
let removed = 0;
let handlers = 0;
let scoped = 0;
let comments = 0;
const unknown = new Map();

// HTML comments carry nothing a reader sees, and the build check rejects
// every "<!" (a comment can hide markup from a scan that a browser runs).
visit(main, "comment", (_node, index, parent) => {
  parent.children.splice(index, 1);
  comments += 1;
  return [SKIP, index];
});

visit(main, "element", (node, index, parent) => {
  // Formulas: re-render from the TeX annotation with the site's KaTeX.
  const isDisplay = hasClass(node, "katex-display");
  if (isDisplay || (hasClass(node, "katex") && !hasClass(parent, "katex-display"))) {
    const annotation = findFirst(node, (n) => n.tagName === "annotation" && n.properties?.encoding === "application/x-tex");
    if (!annotation) {
      formulaErrors.push("a formula without a TeX annotation");
      return SKIP;
    }
    const tex = textOf(annotation);
    let html;
    try {
      html = katex.renderToString(tex, { displayMode: isDisplay, output: "htmlAndMathml", strict: "ignore", throwOnError: true });
    } catch (error) {
      formulaErrors.push(`${JSON.stringify(tex)}: ${error.message}`);
      return SKIP;
    }
    const replacement = fromHtml(html, { fragment: true }).children;
    parent.children.splice(index, 1, ...replacement);
    formulas += 1;
    return [SKIP, index + replacement.length];
  }

  // Scripts and styles never ride along; the site supplies both.
  if (node.tagName === "script" || node.tagName === "style" || node.tagName === "link") {
    parent.children.splice(index, 1);
    removed += 1;
    return [SKIP, index];
  }

  // `main` itself is only the container; its children are what gets written.
  if (node !== main && !READING_ELEMENTS.has(node.tagName.toLowerCase())) {
    unknown.set(node.tagName, (unknown.get(node.tagName) ?? 0) + 1);
  }

  for (const key of Object.keys(node.properties ?? {})) {
    if (/^on/i.test(key)) {
      delete node.properties[key];
      handlers += 1;
    }
  }

  if (node.tagName === "img") {
    const src = String(node.properties?.src ?? "");
    const match = /^data:([\w+./-]+);base64,(.*)$/s.exec(src);
    if (!match) {
      fail(
        /^(?:https?:)?\/\//i.test(src)
          ? `image from another site (${src.slice(0, 80)}): the page must not load anything from elsewhere; embed it in the source page`
          : `image with a src that is not embedded (${src.slice(0, 60)}) would break; embed it in the source page`
      );
    }
    const ext = mimeExt[match[1]];
    if (!ext) fail(`unsupported embedded image type ${match[1]}`);
    const bytes = Buffer.from(match[2], "base64");
    const name = `${createHash("sha256").update(bytes).digest("hex").slice(0, 12)}.${ext}`;
    imageFiles.set(name, bytes);
    node.properties.src = `img/${name}`;
    images += 1;
    node.properties.loading = "lazy";
    node.properties.decoding = "async";
  }

  if (node.tagName === "a" && /^https?:/.test(String(node.properties?.href ?? ""))) {
    node.properties.rel = ["noopener", "noreferrer"];
  }

  if (!node.properties?.lang && (classesOf(node).some((c) => englishClasses.has(c)) || (node.tagName === "ol" && hasClass(node, "refs")))) {
    node.properties.lang = "en";
  }
  return CONTINUE;
});

if (unknown.size > 0) {
  fail(
    `elements that are not allowed on a reading page: ${[...unknown].map(([tag, n]) => `<${tag}> ×${n}`).join(", ")}.\n` +
      "  Fix the source page, or, if the element is harmless (no scripts, no loading, no forms), add it to\n" +
      "  READING_ELEMENTS in src/lib/schema/reading-html.mjs."
  );
}

// Header cells of a table's header rows: tell screen readers which way they
// apply (the generator does not set it).
for (const thead of findAll(main, (n) => n.tagName === "thead")) {
  for (const th of findAll(thead, (n) => n.tagName === "th")) {
    if (!th.properties.scope) {
      th.properties.scope = "col";
      scoped += 1;
    }
  }
}

if (formulaErrors.length > 0) {
  fail(`${formulaErrors.length} formula(s) failed to render with the site's KaTeX ${katex.version}:\n  ${formulaErrors.slice(0, 10).join("\n  ")}`);
}

// Duplicate ids (e.g. two figures that both use <title id="pe-title">)
// break aria-labelledby and anchors. Ids inside a figure are local to it,
// so a clash there is renamed together with the figure's own references.
const seenIds = new Set();
let renamedIds = 0;
function claimIds(root) {
  visit(root, "element", (node) => {
    if (node !== root && node.tagName === "svg") {
      const local = findAll(node, (n) => n.properties?.id).map((n) => String(n.properties.id));
      const rename = new Map(local.filter((id) => seenIds.has(id)).map((id) => [id, `${id}-${(renamedIds += 1)}`]));
      if (rename.size > 0) {
        visit(node, "element", (el) => {
          for (const [key, value] of Object.entries(el.properties ?? {})) {
            if (Array.isArray(value)) {
              el.properties[key] = value.map((token) => rename.get(String(token)) ?? token);
            } else if (typeof value === "string") {
              let next = rename.get(value) && key === "id" ? rename.get(value) : value;
              for (const [from, to] of rename) next = next.replaceAll(`#${from})`, `#${to})`).replace(new RegExp(`^#${from}$`), `#${to}`);
              el.properties[key] = next;
            }
          }
        });
      }
      for (const id of local) seenIds.add(rename.get(id) ?? id);
      return SKIP;
    }
    const id = node.properties?.id;
    if (id) {
      if (seenIds.has(String(id))) console.warn(`import-reading: duplicate id "${id}" outside a figure (fix it in the source page)`);
      seenIds.add(String(id));
    }
    return CONTINUE;
  });
}
claimIds(main);

const ids = new Set(findAll(main, (n) => n.properties?.id).map((n) => String(n.properties.id)));
const missing = toc.filter((item) => !ids.has(item.href.slice(1)));
if (missing.length > 0) fail(`section nav points at missing ids: ${missing.map((m) => m.href).join(", ")}`);

const paperTitle = /^paperTitle:\s*["']?(.+?)["']?\s*$/m.exec(note)?.[1];
if (paperTitle && paperTitle !== title) {
  console.warn(`import-reading: page title "${title}" differs from paperTitle "${paperTitle}" in ${notePathShown}`);
}

// ---------- write ----------
// The serializer escapes only '"' and "&" in attribute values, but the build
// check rejects a raw "<" or ">" there (a scan cannot tell it from markup).
// The two are swapped for private-use characters before serializing and
// written as references after, so the page reads the same.
const LT = "\uE000";
const GT = "\uE001";
const placeholder = /[\uE000\uE001]/;
let escapedAttributes = 0;
visit(main, (node) => {
  if (node.type === "text" && placeholder.test(node.value)) fail("the page contains U+E000 or U+E001, which the import uses internally");
  if (node.type !== "element") return;
  const swap = (value) => {
    if (typeof value !== "string") return value;
    if (placeholder.test(value)) fail("the page contains U+E000 or U+E001, which the import uses internally");
    if (!/[<>]/.test(value)) return value;
    escapedAttributes += 1;
    return value.replaceAll("<", LT).replaceAll(">", GT);
  };
  for (const [key, value] of Object.entries(node.properties ?? {})) {
    if (placeholder.test(key)) fail("the page contains U+E000 or U+E001, which the import uses internally");
    node.properties[key] = Array.isArray(value) ? value.map(swap) : swap(value);
  }
});
const outDir = path.join(ROOT, "src", "readings", slug);
const body = toHtml({ type: "root", children: main.children }).replaceAll(LT, "&#x3C;").replaceAll(GT, "&#x3E;");
const problems = readingHtmlProblems(body);
if (problems.length > 0) {
  fail(`the page breaks the reading-page rules (src/lib/schema/reading-html.mjs), nothing written:\n  ${problems.slice(0, 20).join("\n  ")}`);
}
rmSync(imgDir, { recursive: true, force: true });
if (imageFiles.size > 0) mkdirSync(imgDir, { recursive: true });
for (const [name, bytes] of imageFiles) writeFileSync(path.join(imgDir, name), bytes);
mkdirSync(outDir, { recursive: true });
writeFileSync(path.join(outDir, "page.html"), `${body.trim()}\n`);
const meta = { source: path.basename(source), title, kicker, byline, toc, legend: legendItems };
writeFileSync(path.join(outDir, "meta.json"), `${JSON.stringify(meta, null, 2)}\n`);

console.log(
  `imported ${path.basename(source)} -> ${path.relative(ROOT, outDir)}/ (${(Buffer.byteLength(body) / 1e6).toFixed(2)} MB HTML, ` +
    `${formulas} formulas re-rendered with KaTeX ${katex.version}, ${images} images -> ${path.relative(ROOT, imgDir)}/` +
    `${renamedIds ? `, ${renamedIds} clashing figure ids renamed` : ""}` +
    `${removed ? `, ${removed} script/style tags dropped` : ""}` +
    `${comments ? `, ${comments} comments dropped` : ""}` +
    `${escapedAttributes ? `, "<" or ">" escaped in ${escapedAttributes} attribute values` : ""}` +
    `${handlers ? `, ${handlers} event-handler attributes removed` : ""}` +
    `${scoped ? `, scope="col" on ${scoped} header cells` : ""})`
);
