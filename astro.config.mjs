import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { defineConfig } from "astro/config";
import { unified } from "@astrojs/markdown-remark";
import mdx from "@astrojs/mdx";
import sitemap from "@astrojs/sitemap";
import tailwindcss from "@tailwindcss/vite";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";

import { site as siteInfo } from "./src/lib/site.ts";

// The site's address, written once. Pages read it back as
// import.meta.env.SITE and import.meta.env.BASE_URL (canonical and og URLs,
// RSS, robots.txt, JSON-LD), so moving the site means changing only these two.
const SITE = "https://ryanw0608.github.io";
const BASE = "/HomePage/";

// Paper-reading notes as the sitemap needs them: visibility: "unlisted"
// notes are built but must never be advertised (see
// src/lib/schema/frontmatter.ts) — robots.txt announces the sitemap to every
// crawler, so their URLs are filtered out here — and the others get their
// last-updated date as <lastmod>.
function readingNotes() {
  const unlisted = new Set();
  const lastmod = new Map();
  const dir = fileURLToPath(new URL("./src/content/paper-reading/", import.meta.url));
  let files = [];
  try {
    files = readdirSync(dir);
  } catch {
    return { unlisted, lastmod };
  }
  for (const file of files) {
    if (!/\.(md|mdx)$/.test(file)) continue;
    const raw = readFileSync(`${dir}${file}`, "utf8");
    const pathname = `${BASE}paper-reading/${file.replace(/\.(md|mdx)$/, "")}/`;
    if (/^visibility:\s*["']?unlisted["']?\s*$/m.test(raw)) unlisted.add(pathname);
    const date = (key) => new RegExp(`^${key}:\\s*["']?(\\d{4}-\\d{2}-\\d{2})`, "m").exec(raw)?.[1];
    const changed = date("updated") ?? date("date");
    if (changed) lastmod.set(pathname, changed);
  }
  return { unlisted, lastmod };
}

const notes = readingNotes();

export default defineConfig({
  site: SITE,
  base: BASE,
  trailingSlash: "always",
  output: "static",
  // Keep the layout with its HTML even if a cached page outlives a
  // deployment's hashed CSS assets on GitHub Pages.
  build: { inlineStylesheets: "always" },
  markdown: {
    syntaxHighlight: "shiki",
    shikiConfig: {
      themes: {
        light: "github-light",
        dark: "github-dark"
      },
      defaultColor: false
    },
    processor: unified({
      remarkPlugins: [remarkMath],
      rehypePlugins: [rehypeKatex]
    })
  },
  integrations: [
    mdx(),
    sitemap({
      filter: (page) => {
        const { pathname } = new URL(page);
        // Unlisted notes are link-only.
        if (notes.unlisted.has(pathname)) return false;
        // /stats/ only shows a placeholder until the stats Worker is configured.
        if (!siteInfo.siteApi && pathname === `${BASE}stats/`) return false;
        return true;
      },
      serialize: (item) => {
        const changed = notes.lastmod.get(new URL(item.url).pathname);
        return changed ? { ...item, lastmod: changed } : item;
      }
    })
  ],
  vite: {
    plugins: [tailwindcss()]
  }
});
