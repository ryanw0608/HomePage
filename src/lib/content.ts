import type { CollectionEntry } from "astro:content";

import { withBase } from "@/lib/paths";
import { readingHtmlProblems } from "@/lib/schema/reading-html.mjs";

type VisibilityData = { draft?: boolean; visibility?: "public" | "unlisted" | "private" };

// Everything that gets BUILT: public + unlisted. Dev shows drafts too.
export function publicEntries<T extends { data: VisibilityData }>(entries: T[]): T[] {
  return import.meta.env.PROD
    ? entries.filter((entry) => !entry.data.draft && entry.data.visibility !== "private")
    : entries;
}

// Everything that gets LISTED (indexes, RSS, counts, prev/next, related):
// public only — unlisted pages are reachable by URL but never advertised.
export function listedEntries<T extends { data: VisibilityData }>(entries: T[]): T[] {
  return import.meta.env.PROD
    ? publicEntries(entries).filter((entry) => entry.data.visibility !== "unlisted")
    : entries;
}

export function byDateDesc<T extends { data: { date: Date } }>(a: T, b: T): number {
  return b.data.date.getTime() - a.data.date.getTime();
}

export function readingTime(text: string): number {
  const cjk = Array.from(text.matchAll(/[\u4e00-\u9fff]/g)).length;
  const words = text.replace(/[\u4e00-\u9fff]/g, " ").trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(cjk / 450 + words / 220));
}

export function entrySlug(entry: { id: string }): string {
  return entry.id;
}

export function entryPath(collection: "paper-reading", entry: { id: string }): string {
  return withBase(`${collection}/${entry.id}/`);
}

type HtmlNoteEntry = {
  id: string;
  body?: string;
  data: { format?: "mdx" | "html" };
};

export function isHtmlNote(entry: HtmlNoteEntry): boolean {
  return entry.data.format === "html";
}

// A `format: "html"` note is an imported paper reading: its content lives in
// src/readings/<id>/ (written by `npm run import-reading`) and is rendered by
// ReadingLayout. Fails the build when the import is missing, when the .mdx
// still has a body (which would silently never render), or when page.html
// breaks the rules in src/lib/schema/reading-html.mjs (it is injected with
// set:html, so a hand edit must not be able to add script or remote loads).
export interface ReadingMeta {
  source: string;
  title: string;
  kicker: string;
  byline: string;
  toc: { href: string; n: string; label: string }[];
  legend: { className: string; label: string; description: string }[];
}

// Bundled by Vite from the project root, so nothing depends on the directory
// the build is started from (and dev reloads when a page is re-imported).
const readingPages = import.meta.glob<string>("/src/readings/*/page.html", {
  query: "?raw",
  import: "default",
  eager: true
});
const readingMetas = import.meta.glob<ReadingMeta>("/src/readings/*/meta.json", {
  import: "default",
  eager: true
});
const readingDir = (id: string) => `src/readings/${id}`;

function readingFiles(id: string): { html?: string; meta?: ReadingMeta } {
  return { html: readingPages[`/${readingDir(id)}/page.html`], meta: readingMetas[`/${readingDir(id)}/meta.json`] };
}

export function checkHtmlNote(entry: HtmlNoteEntry): void {
  if (!isHtmlNote(entry)) return;
  const dir = readingDir(entry.id);
  const { html, meta } = readingFiles(entry.id);
  if (html === undefined || meta === undefined) {
    throw new Error(`${entry.id}: format "html" but ${dir}/ is missing (npm run import-reading -- ${entry.id} <file.html>)`);
  }
  if ((entry.body ?? "").trim() !== "") {
    throw new Error(`${entry.id}: format "html" notes keep only frontmatter; the content comes from the imported page`);
  }
  const problems = readingHtmlProblems(html);
  if (problems.length > 0) {
    const shown = problems.slice(0, 10).map((problem) => `  - ${problem}`).join("\n");
    const more = problems.length > 10 ? `\n  … and ${problems.length - 10} more` : "";
    throw new Error(
      `${entry.id}: ${dir}/page.html breaks the reading-page rules (src/lib/schema/reading-html.mjs):\n${shown}${more}\n` +
        "Re-import with `npm run import-reading`, or fix the file by hand."
    );
  }
}

export function loadReading(id: string): { html: string; meta: ReadingMeta } {
  const { html, meta } = readingFiles(id);
  if (html === undefined || meta === undefined) throw new Error(`${id}: ${readingDir(id)}/ is missing`);
  return { html, meta };
}

// From `site` and `base` in astro.config.mjs.
export function absoluteEntryUrl(collection: "paper-reading", entry: { id: string }): string {
  return new URL(entryPath(collection, entry), import.meta.env.SITE).toString();
}

export type PaperReading = CollectionEntry<"paper-reading">;
