import type { PaperReading } from "@/lib/content";
import { entryPath, isHtmlNote, readingTime } from "@/lib/content";

/** Serialize data for an inline <script type="application/ld+json"> block, escaping "<" so no value can close the tag. */
export function jsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

/** Format a Date as YYYY-MM-DD (UTC ISO date). */
export function isoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Clamp a 1–5 rating and format as filled/empty dots (e.g. ●●●●○). */
export function ratingDots(rating: number): string {
  const clamped = Math.min(5, Math.max(1, Math.round(rating)));
  return "●".repeat(clamped) + "○".repeat(5 - clamped);
}

/** Shared EntryRow props derived from a paper-reading collection entry. */
export function paperRowProps(entry: PaperReading) {
  return {
    href: entryPath("paper-reading", entry),
    title: entry.data.title,
    summary: entry.data.summary,
    datestamp: isoDate(entry.data.date),
    annotation: [
      entry.data.paperTitle !== entry.data.title && entry.data.paperTitle,
      entry.data.venue,
      String(entry.data.year)
    ]
      .filter(Boolean)
      .join(" · "),
    tags: entry.data.tags,
    minutes: isHtmlNote(entry) ? undefined : readingTime(entry.body ?? ""),
    lang: entry.data.language,
    tldr: entry.data.tldr
  };
}
