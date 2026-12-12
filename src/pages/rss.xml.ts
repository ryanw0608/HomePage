import rss from "@astrojs/rss";
import type { APIContext } from "astro";

import { feedEntries } from "@/lib/feed";
import { withBase } from "@/lib/paths";
import { site } from "@/lib/site";

export async function GET(context: APIContext) {
  const home = new URL(withBase(), context.site);
  const feed = new URL("rss.xml", home);

  const entries = await feedEntries();

  return rss({
    title: site.title,
    description: `New publications and paper reading notes by ${site.title}.`,
    site: home.href,
    stylesheet: withBase("rss.css"),
    xmlns: { atom: "http://www.w3.org/2005/Atom" },
    customData: `<language>en</language><atom:link href="${feed.href}" rel="self" type="application/rss+xml"/>`,
    items: entries.map((entry) => ({
      title: entry.title,
      description: entry.description,
      categories: [entry.category],
      pubDate: entry.date,
      link: new URL(entry.path, home).href
    }))
  });
}
