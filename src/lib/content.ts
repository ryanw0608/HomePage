import { existsSync, readFileSync } from "node:fs";

import type { CollectionEntry } from "astro:content";

import { site } from "@/lib/site";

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
  return `${import.meta.env.BASE_URL}${collection}/${entry.id}/`;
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
// ReadingLayout. Fails the build when the import is missing or when the .mdx
// still has a body, which would silently never render.
export interface ReadingMeta {
  source: string;
  title: string;
  kicker: string;
  byline: string;
  toc: { href: string; n: string; label: string }[];
  legend: { className: string; label: string; description: string }[];
}

const readingDir = (id: string) => `src/readings/${id}`;

export function checkHtmlNote(entry: HtmlNoteEntry): void {
  if (!isHtmlNote(entry)) return;
  const dir = readingDir(entry.id);
  if (!existsSync(`${dir}/page.html`) || !existsSync(`${dir}/meta.json`)) {
    throw new Error(`${entry.id}: format "html" but ${dir}/ is missing (npm run import-reading -- ${entry.id} <file.html>)`);
  }
  if ((entry.body ?? "").trim() !== "") {
    throw new Error(`${entry.id}: format "html" notes keep only frontmatter; the content comes from the imported page`);
  }
}

export function loadReading(id: string): { html: string; meta: ReadingMeta } {
  const dir = readingDir(id);
  return {
    html: readFileSync(`${dir}/page.html`, "utf8"),
    meta: JSON.parse(readFileSync(`${dir}/meta.json`, "utf8")) as ReadingMeta
  };
}

export function absoluteEntryUrl(collection: "paper-reading", entry: { id: string }): string {
  return new URL(`${collection}/${entry.id}/`, site.url).toString();
}

export type PaperReading = CollectionEntry<"paper-reading">;
