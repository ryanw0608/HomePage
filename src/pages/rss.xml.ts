import rss from "@astrojs/rss";
import type { APIContext } from "astro";
import { getCollection } from "astro:content";

import { absoluteEntryUrl, byDateDesc, listedEntries } from "@/lib/content";
import { withBase } from "@/lib/paths";
import { site } from "@/lib/site";

export async function GET(context: APIContext) {
  const home = new URL(withBase(), context.site);
  const feed = new URL("rss.xml", home);

  const items = listedEntries(await getCollection("paper-reading"))
    .sort(byDateDesc)
    .map((entry) => ({
      title: entry.data.title,
      // The English one-line summary for readers who do not read Chinese,
      // then the Chinese description.
      description: [entry.data.tldr, entry.data.description].filter(Boolean).join("\n\n"),
      pubDate: entry.data.date,
      link: absoluteEntryUrl("paper-reading", entry)
    }));

  return rss({
    title: site.title,
    description: site.description,
    site: home.href,
    xmlns: { atom: "http://www.w3.org/2005/Atom" },
    customData: `<language>en</language><atom:link href="${feed.href}" rel="self" type="application/rss+xml"/>`,
    items
  });
}
