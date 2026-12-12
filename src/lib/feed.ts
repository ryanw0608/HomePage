import { getCollection } from "astro:content";

import { publications } from "@/data/publications";
import { entryPath, listedEntries } from "@/lib/content";
import { withBase } from "@/lib/paths";

// Both the HTML preview and the feed use the same order, links and visibility rules.
export async function feedEntries() {
  const notes = listedEntries(await getCollection("paper-reading")).map((note) => ({
    title: note.data.title,
    category: "Reading note",
    date: note.data.date,
    path: entryPath("paper-reading", note),
    description: [note.data.tldr, note.data.description].filter(Boolean).join("\n\n")
  }));
  const papers = publications.map((paper) => ({
    title: paper.title,
    category: "Publication",
    date: new Date(paper.date),
    path: withBase(`publications/#${paper.id}`),
    description: paper.summary
  }));
  return [...notes, ...papers].sort((a, b) => b.date.getTime() - a.date.getTime());
}
