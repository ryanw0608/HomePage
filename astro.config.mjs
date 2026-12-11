import { readFileSync, readdirSync } from "node:fs";

import { defineConfig } from "astro/config";
import { unified } from "@astrojs/markdown-remark";
import mdx from "@astrojs/mdx";
import sitemap from "@astrojs/sitemap";
import tailwindcss from "@tailwindcss/vite";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";

// Scan the paper notes' frontmatter once for two sitemap concerns:
// - visibility: "unlisted" notes are built but must never be advertised
//   (see src/lib/schema/frontmatter.ts); robots.txt announces the sitemap
//   to every crawler, so their URLs are filtered out of it here.
// - format: "html" notes are static pages in public/, which the sitemap
//   integration cannot see, so their URLs are added explicitly.
function scanNotes() {
  const unlisted = new Set();
  const htmlPages = [];
  const dir = "src/content/paper-reading";
  let files = [];
  try {
    files = readdirSync(dir);
  } catch {
    return { unlisted, htmlPages };
  }
  for (const file of files) {
    if (!/\.(md|mdx)$/.test(file)) continue;
    const raw = readFileSync(`${dir}/${file}`, "utf8");
    const path = `/HomePage/paper-reading/${file.replace(/\.(md|mdx)$/, "")}/`;
    if (/^visibility:\s*["']?unlisted["']?\s*$/m.test(raw)) {
      unlisted.add(path);
    } else if (/^format:\s*["']?html["']?\s*$/m.test(raw) && !/^draft:\s*true\s*$/m.test(raw)) {
      htmlPages.push(`https://ryanw0608.github.io${path}`);
    }
  }
  return { unlisted, htmlPages };
}

const { unlisted, htmlPages } = scanNotes();

export default defineConfig({
  site: "https://ryanw0608.github.io",
  base: "/HomePage/",
  trailingSlash: "always",
  output: "static",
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
      customPages: htmlPages,
      filter: (page) => {
        const { pathname } = new URL(page);
        // Unlisted notes are link-only.
        return !unlisted.has(pathname);
      }
    })
  ],
  vite: {
    plugins: [tailwindcss()]
  }
});
