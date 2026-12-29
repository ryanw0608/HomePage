# Authoring Handbook

How to write and publish paper-reading notes and publications on this site.

The site has no web editor (Studio was removed 2026-12-11). One source of truth, git-versioned MDX:

1. **Editor + git** — VS Code/Obsidian with the `npm run new:paper` scaffold.
2. **Notion** — capture inbox only, never authoritative. Promote captures via the scaffold
   (checklist below).

Publications and homepage news are plain data in `src/data/publications.ts`. List only real, public
papers. Keep `venue: "arXiv preprint"` until a paper is accepted. The homepage previews the first
three papers. Use `takeaway` for a short finding with comparison conditions. Set a news item's
`release` to the paper ID only when the announcement repeats the featured paper and its links.
The homepage skips that announcement while the same paper is featured.
On the publication page, `results.metrics` is displayed alongside `results.conditions`, which
should describe the baseline and evaluation settings. Use `results.detail` for results that
require a different comparison. Add alphaXiv links only to Ryan's own publications in
`src/data/publications.ts`. Keep alphaXiv out of the reading index and reading notes.

The RSS feed (`/rss.xml`) and its subscription page (`/rss/`) share `src/lib/feed.ts`. They include
publications and listed paper-reading notes, newest first. The preview shows the latest five.
Keep publication IDs stable because their `/publications/#<id>` links also serve as feed GUIDs.
News items stay on the homepage.

Per-note visibility (frontmatter): `draft: true` = work-in-progress, never built;
`visibility: "unlisted"` = built but reachable by URL only (no indexes/RSS/sitemap/robots);
`visibility: "private"` = never built. Default is `public`.

## Quickstart

```bash
npm run new:paper lynx-kv-transfer "Lynx: Progressive Speculative Quantization"

# edit src/content/paper-reading/<slug>.mdx, then:
npm run check     # schema + types
npm run dev       # live preview at localhost:4321/HomePage/
# For publication, see the checklist below.
```

The scaffold stamps today's date, `draft: true`, and enum defaults that pass validation. Slugs are
ASCII kebab-case and permanent once published.

## Paper readings (imported HTML)

Close readings are written outside the site, as single-file HTML pages built under
`~/reading/<paper>/` (original text paragraph by paragraph, Chinese translation, notes alongside,
redrawn figures). The site imports their content and renders it with its own header, footer,
fonts and light/dark themes, so every reading looks like part of the site and nothing in the
generator has to change. The owner decided (2026-12-11) these reading excerpts may be published.

1. Create `src/content/paper-reading/<slug>.mdx` with the usual frontmatter plus
   `format: "html"` and **no body**. A draft may be committed before it is imported: a
   `draft: true` or `visibility: "private"` html note that is not imported yet (or whose
   `page.html` breaks the rules below) only prints a `[paper-reading] skipped …` warning and gets
   no page; once it is published, the same problem fails the build.
2. Import the page (re-run whenever the source page is regenerated):

   ```bash
   npm run import-reading -- example-note "$HOME/reading/example-note/paper.html"
   ```

What the import does (`scripts/import-reading.mjs`):

- keeps `<main class="wrap">` as `src/readings/<slug>/page.html` and the header text, section nav
  and highlight legend as `src/readings/<slug>/meta.json`; the template's own header band, fonts,
  colours and script are dropped;
- re-renders every formula from its TeX annotation with the site's KaTeX (no CDN, and the markup
  always matches the KaTeX CSS the site ships);
- writes embedded base64 images to `public/paper-reading/<slug>/img/` (lazy-loaded);
- marks the English original `lang="en"`, adds `scope="col"` to table header cells, and renames
  figure ids that clash between figures;
- sanitizes the markup: only the elements in `READING_ELEMENTS`
  (`src/lib/schema/reading-html.mjs`) may appear — anything else fails the import and prints the
  element name (how to allow a new one is in that file's header comment); `on*` attributes are
  dropped; HTML comments are removed; links may only be `#anchors`, `http(s):` or `mailto:`;
  images must be base64-embedded PNG, JPEG, WebP or GIF in the source page (an external image
  URL or an embedded SVG image fails the import); `<` and `>` inside attribute values are written
  as `&#x3C;` / `&#x3E;`; the slug must match `SLUG_RE`;
- fails loudly if the page structure is not the reading template's (`header.top`, `nav.toc`,
  `main.wrap`) or a formula does not render.

The layout lives in `src/layouts/ReadingLayout.astro` and the styles in `src/styles/reading.css`.
Figures retain their original colours on a light background in dark mode. Optional progressive
reader scripts live under `src/scripts/` (display preferences, section/figure outline, citation
previews, figure zoom and anchor helpers). Only display preferences persist.

- Keep section and paragraph IDs stable across imports. The outline and shareable section or
  paragraph anchor links depend on these IDs.
- The chapter menu uses `.sec-head` and `h3.sub`. The figure menu uses `.figrow` and `.auxrow`
  with captions. The list page offers shortcuts to the digest, abstract, Section 4 and
  overview when present in the imported table of contents.
- Language settings apply to paired paragraphs, captions and footnotes. Keep formulas outside
  those pairs. With JavaScript disabled or when printing, both languages and all notes remain.
- The reading layout uses the imported legend for the floating colour key. Keep labels short
  enough to read together on a phone. Switching highlights off also hides the key.
- Put a display formula and its optional `.eqno` inside `.eqbox`. The reader fits the formula
  to the column down to 75% of the selected Chinese body size. Longer expressions can wrap
  at outer operators and between function arguments. Unbreakable expressions scroll.
  Use `<span class="nb">` for a short inline formula and its trailing punctuation.
- Wrap tables in `.tblwrap` and SVG figures in `.svgwrap`. Only overflowing boxes get a
  horizontal scroll hint. For alternate layouts, put the diagrams in adjacent
  `.svgwrap.wide` and `.svgwrap.narrow` containers. Screens up to 600px use the narrow SVG
  at column width. Larger screens and print use the wide one. Both versions support zoom.

For a published note the build fails if it has not been imported, its `.mdx` has
a body, or its `page.html` breaks the sanitizing rules (drafts and private notes only warn, see
step 1). `src/lib/content.ts` re-checks `page.html` at build time. That check is a regex scan,
not a parser, so it only accepts the exact shape the import writes; the rules are in the header
comment of `src/lib/schema/reading-html.mjs`. In short: no comments or CDATA; end tags plain
`</name>`; no `name` attribute (it can shadow `document` methods the page script uses); attribute values
double-quoted, with tags and attributes split only on HTML whitespace; no bare `<`, `>` or
backslash in attribute values, and only the five lowercase named entities plus numeric ones;
`img` `src` must be `img/<12 hex>.<png|jpg|webp|gif>`; `url()` may only point at an in-page
`#id`; inline `style` may only use `var()`, `calc()` and `url(#id)`; no image-loading CSS
functions in any attribute except human-readable text ones (`alt`, `title`, `aria-label`, …);
`srcset`, `ping`, `attributionsrc` and other request-making attributes are not allowed. Always
change `page.html` by re-importing, never by hand.

On phones (≤ 880px) each paragraph's notes fold behind a button listing the `.card > h4`
headings in order (for example, “批注：背景知识 · 要点”). A page-wide switch
("按需展开 / 全部展开 / 隐藏", default 按需展开) is remembered per device. Linking directly to
a paragraph's row ID opens its folded notes. Ordinary scrolling preserves the folded state,
and choosing 隐藏 keeps notes hidden even on direct links. Without JavaScript every note is
shown. Figures open in a native `<dialog>`: an opaque toolbar holds the
hint and the close button above a separately scrolling area; arrow keys, PageUp/PageDown and
Home/End pan the figure; on narrow screens an SVG figure opens at least as wide as its viewBox.

## Language policy

- **Paper-reading deep notes: Chinese** (`language: "zh"`). The deep-dive audience is the lab; the
  format follows the FutureMLS reading-note tradition.
- **Every zh note must fill the English `tldr` field** — it feeds the index, RSS, and share cards so
  international readers always get the one-line takeaway.
- `language: "mixed"` requires `primaryLanguage: "zh" | "en"`.

## Frontmatter reference

Shared fields:

| Field | Required | Notes |
|---|---|---|
| `title` | yes | Display title. Papers use `Reading: <short name>` |
| `description` | yes | One sentence, SEO/share |
| `summary` | yes | 2-3 sentences, shown on index rows |
| `tldr` | policy | One English sentence; required for zh notes |
| `date` | yes | ISO `YYYY-MM-DD` |
| `updated` | no | ISO date |
| `revisit` | no | Spaced-repetition due date |
| `language` | yes | `zh` / `en` / `mixed` |
| `tags` | yes | Keys from `src/data/taxonomy.ts` |
| `related` | no | Slugs of other notes in the same collection (build-verified) |
| `featured`, `draft`, `math` | no | Booleans |

Paper reading adds: `paperTitle`, `authors[]`, `year`, `venue`, `status`
(`queued|reading|skimmed|reviewed|revisit`; `queued` must stay `draft`), `area`, `doi`, `arxivId`,
`paperUrl`, `codeUrl`, `projectUrl`, `takeaways[]`, and the verdict trio:

- `rating`: 1-5 — renders as `●●●●○`
- `recommendation`: `skip | skim | read | must-read`
- `reproducible`: `code+weights | code-only | partial | none`

The verdict strip renders automatically at the top of the article from these fields — never write a
`<Verdict>` manually in a paper note.

## Adding a tag / area

Edit `src/data/taxonomy.ts` first. Unknown keys **fail the build on purpose** — this keeps the tag
space curated. Keys are kebab-case; labels are display text.

## MDX component catalog

Components need **no imports** — write them directly in any `.mdx` file.

```mdx
<Tldr>One-sentence takeaway at the top of a note. Open every note with this.</Tldr>

<Callout type="note" title="...">     // note | insight | warning | question | exam | definition
  Prose callout. `exam` renders as // exam-trap (orange), `definition` as // def (blue).
</Callout>

<Critique
  weaknesses={["Flaw one.", "Flaw two."]}
  improvements={["Fix one.", "Fix two."]}
/>  {/* renders as a unified diff: red - lines, green + lines */}

<WhenMatrix
  helps={["Situations where the method wins."]}
  hurts={["Situations where it loses."]}
/>

<Bench
  caption="Optional caption."
  columns={["speedup", "BLEU"]}
  better={["max", "max"]}          // "max" | "min" | null per column; winner cell highlighted
  rows={[
    { name: "This paper", cells: ["6.1x", 28.4] },
    { name: "EAGLE-3", cells: ["2.5x", 27.3], baseline: true }
  ]}
/>

<FormulaCard formulas={[{ name: "attention", tex: "\\text{softmax}(QK^T/\\sqrt{d_k})V", note: "..." }]} />

<Derivation title="derivation · ..." steps={[{ text: "Step text.", math: "a = b" }]} open />

<Recall items={[{ q: "Question?", a: "Answer." }]} />

<KeyTakeaways items={frontmatter.takeaways} />   {/* or an inline array */}

<Figure src="media/paper-reading/<slug>/fig1.png" alt="..." caption="..." source="paper" sourceUrl="..." />
```

## Note skeletons

**Paper reading** (required rows make a 400-word skim look finished; optional rows carry a
15k-word deep dive):

1. `<Tldr>` — required (verdict strip renders itself from frontmatter)
2. `## Why This Paper Matters` — recommended
3. `## Background` — optional, `###` per prerequisite
4. `## Problem` — required
5. `## Core Idea` — required, `###` per design part
6. `## Walkthrough` (numeric example / timing) — optional
7. `## Experiments` + `<Bench>` — optional
8. `## Verdict` + `<Critique>` + `<WhenMatrix>` — required
9. `## Significance` / related work — optional
10. `## Implementation Notes` — optional
11. `## Appendix` + `<FormulaCard>` — optional
12. `## References` — recommended

## Notion export checklist

Notion → Export → **Markdown & CSV** → unzip, then:

1. Rename the `.md` to your kebab-case slug and change extension to `.mdx`.
2. Paste frontmatter (scaffold a twin file with `npm run new:paper` and copy its header).
3. Move images from the export folder to `public/media/paper-reading/<slug>/` and replace
   `![](...)` with `<Figure src="media/paper-reading/<slug>/name.png" alt="..." caption="..." />`.
4. Convert Notion callouts (`> 💡 ...`) to `<Callout type="insight">...</Callout>`.
5. Check equations: `$...$` and `$$...$$` work as-is (`math: true`); fix any stray escapes.
6. Tables pass through as Markdown; use `<Bench>` instead when a winner should be highlighted.
7. Register any new tags/areas in `src/data/taxonomy.ts`, then `npm run check`.

## Math

Inline `$e = mc^2$`, display `$$...$$`, rendered at build time by KaTeX. KaTeX keeps its own math
typeface alongside the site's Inter body text. Set `math: true` in frontmatter.

## Index behavior

The list includes dates, venues, bilingual summaries and section shortcuts. MDX notes also show
reading time. Year headings appear when entries span years. Ratings and recommendations stay
on the individual pages. Search covers titles, authors, arXiv IDs, summaries and topics.
Filtering runs in the browser. The full list and section links work without JavaScript.

## Publish and verify

Keep queued papers in draft. For a release, set `draft: false`, check visibility and follow the
[deployment checklist](deployment.md). Run `npm run check`, `npm run build` and `git diff --check`
in the appropriate environments. Commit with a concise imperative message. Get Ryan's approval
before each push. A push to `master` automatically updates [the site](https://ryanw0608.github.io/HomePage/).
