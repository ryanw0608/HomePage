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
 * - English original text is marked lang="en"
 *
 * The note src/content/paper-reading/<slug>.mdx must exist with
 * `format: "html"` and no body. Re-run after every regeneration of the
 * source page; the source file itself is never modified.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";

import { fromHtml } from "hast-util-from-html";
import { toHtml } from "hast-util-to-html";
import katex from "katex";
import { CONTINUE, EXIT, SKIP, visit } from "unist-util-visit";

function fail(message) {
  console.error(`import-reading: ${message}`);
  process.exit(1);
}

const [slug, source] = process.argv.slice(2);
if (!slug || !source) fail('usage: npm run import-reading -- <slug> "<path/to/page.html>"');

const notePath = path.join("src", "content", "paper-reading", `${slug}.mdx`);
if (!existsSync(notePath)) fail(`no paper note named ${slug} in src/content/paper-reading/`);
const note = readFileSync(notePath, "utf8");
if (!/^format:\s*["']?html["']?\s*$/m.test(note)) fail(`${notePath} needs \`format: "html"\` in its frontmatter`);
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
const imgDir = path.join("public", "paper-reading", slug, "img");
rmSync(imgDir, { recursive: true, force: true });

const mimeExt = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif", "image/svg+xml": "svg" };
const englishClasses = new Set(["en", "sec-en", "suben"]);
const formulaErrors = [];
let formulas = 0;
let images = 0;
let removed = 0;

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

  if (node.tagName === "img") {
    const src = String(node.properties?.src ?? "");
    const match = /^data:([\w+./-]+);base64,(.*)$/s.exec(src);
    if (match) {
      const ext = mimeExt[match[1]];
      if (!ext) fail(`unsupported embedded image type ${match[1]}`);
      const bytes = Buffer.from(match[2], "base64");
      const name = `${createHash("sha256").update(bytes).digest("hex").slice(0, 12)}.${ext}`;
      mkdirSync(imgDir, { recursive: true });
      writeFileSync(path.join(imgDir, name), bytes);
      node.properties.src = `img/${name}`;
      images += 1;
    } else if (!/^https?:/.test(src)) {
      fail(`image with a relative src (${src.slice(0, 60)}) would break; embed it in the source page`);
    }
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
  console.warn(`import-reading: page title "${title}" differs from paperTitle "${paperTitle}" in ${notePath}`);
}

// ---------- write ----------
const outDir = path.join("src", "readings", slug);
mkdirSync(outDir, { recursive: true });
const body = toHtml({ type: "root", children: main.children });
writeFileSync(path.join(outDir, "page.html"), `${body.trim()}\n`);
const meta = { source: path.basename(source), title, kicker, byline, toc, legend: legendItems };
writeFileSync(path.join(outDir, "meta.json"), `${JSON.stringify(meta, null, 2)}\n`);

console.log(
  `imported ${path.basename(source)} -> ${outDir}/ (${(Buffer.byteLength(body) / 1e6).toFixed(2)} MB HTML, ` +
    `${formulas} formulas re-rendered with KaTeX ${katex.version}, ${images} images -> ${imgDir}/` +
    `${renamedIds ? `, ${renamedIds} clashing figure ids renamed` : ""}` +
    `${removed ? `, ${removed} script/style tags dropped` : ""})`
);
