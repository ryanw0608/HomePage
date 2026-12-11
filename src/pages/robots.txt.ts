import type { APIContext } from "astro";

import { withBase } from "@/lib/paths";

// Generated so the sitemap address follows `site` and `base` in astro.config.mjs.
export function GET(context: APIContext) {
  const sitemap = new URL(withBase("sitemap-index.xml"), context.site);
  return new Response(`User-agent: *\nAllow: /\n\nSitemap: ${sitemap.href}\n`, {
    headers: { "Content-Type": "text/plain; charset=utf-8" }
  });
}
