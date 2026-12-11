import { existsSync } from "node:fs";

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
  data: { format?: "mdx" | "html"; draft?: boolean; visibility?: "public" | "unlisted" | "private" };
};

export function isHtmlNote(entry: HtmlNoteEntry): boolean {
  return entry.data.format === "html";
}

// Guard for `format: "html"` notes, whose page is a static file in public/
// (always shipped as-is). Fails the build when the page is missing, when
// the .mdx still has a body that would silently never render, or when the
// note is draft/private while its public page would still be published.
export function checkHtmlNote(entry: HtmlNoteEntry): void {
  if (!isHtmlNote(entry)) return;
  const file = `public/paper-reading/${entry.id}/index.html`;
  if (!existsSync(file)) {
    throw new Error(`${entry.id}: format "html" but ${file} is missing (npm run html-note -- ${entry.id} <file.html>)`);
  }
  if ((entry.body ?? "").trim() !== "") {
    throw new Error(`${entry.id}: format "html" notes keep only frontmatter; move the body into the HTML page`);
  }
  if (entry.data.draft || entry.data.visibility === "private") {
    throw new Error(`${entry.id}: draft/private, but ${file} would still be published; remove it or publish the note`);
  }
}

export function absoluteEntryUrl(collection: "paper-reading", entry: { id: string }): string {
  return new URL(`${collection}/${entry.id}/`, site.url).toString();
}

export type PaperReading = CollectionEntry<"paper-reading">;
