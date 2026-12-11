import rss from "@astrojs/rss";
import { getCollection } from "astro:content";

import { absoluteEntryUrl, byDateDesc, listedEntries } from "@/lib/content";
import { site } from "@/lib/site";

export async function GET() {
  const items = listedEntries(await getCollection("paper-reading"))
    .sort(byDateDesc)
    .map((entry) => ({
      title: entry.data.title,
      description: entry.data.description,
      pubDate: entry.data.date,
      link: absoluteEntryUrl("paper-reading", entry)
    }));

  return rss({
    title: site.title,
    description: site.description,
    site: site.url,
    items
  });
}
