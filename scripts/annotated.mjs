#!/usr/bin/env node
/*
 * Copy a standalone annotated reading page (e.g. one produced in
 * ~/reading/<name>/) into the site as the annotated edition of a paper note.
 *
 *   npm run annotated -- <slug> "<path/to/page.html>"
 *
 * The note src/content/paper-reading/<slug>.mdx must exist; set
 * `annotated: true` in its frontmatter so the site links to the page.
 */
import { copyFileSync, existsSync, mkdirSync, statSync } from "node:fs";
import path from "node:path";
import process from "node:process";

const [slug, source] = process.argv.slice(2);
if (!slug || !source) {
  console.error('usage: npm run annotated -- <slug> "<path/to/page.html>"');
  process.exit(1);
}
if (!existsSync(path.join("src", "content", "paper-reading", `${slug}.mdx`))) {
  console.error(`no paper note named ${slug} in src/content/paper-reading/`);
  process.exit(1);
}
if (!existsSync(source)) {
  console.error(`source not found: ${source}`);
  process.exit(1);
}

const dir = path.join("public", "paper-reading", slug, "annotated");
mkdirSync(dir, { recursive: true });
const target = path.join(dir, "index.html");
copyFileSync(source, target);
console.log(`copied ${source} -> ${target} (${(statSync(target).size / 1e6).toFixed(1)} MB)`);
console.log("make sure the note has `annotated: true` in its frontmatter");
