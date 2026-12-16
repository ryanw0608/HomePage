# Claude Code Handoff

Read this file first, then read:

1. `AGENTS.md`
2. `docs/handoff/claude-code-handoff.md`
3. `docs/authoring.md` (content workflow — most day-to-day work starts here)
4. `docs/deployment.md`

## Current Mandate

On 2026-12-11 the owner retired the earlier **Terminal Luxe** direction ("浮夸但不高级") and asked for
a refined academic homepage with a genuinely comfortable reading experience; tasteful, purposeful
animation may stay. Implemented as:

- Since 2026-12-16, Auto follows the colour scheme the visitor's device or browser is set to
  (`prefers-color-scheme`), and keeps following it while the page is open. The owner rejected the
  local-clock rule of 2026-12-15: the theme must not be decided separately from the device.
  The header selector pins Light or Dark (`yw-theme-v2`), and Auto clears the pin. Pins saved
  under the old `yw-theme` key are dropped.
  Without JavaScript the page follows the system colour scheme. Tokens use
  `light-dark()` in `src/styles/global.css`; warm paper / warm ink, one teal accent (matches the
  Arbora figure), warm secondary for venues.
- Type: Source Serif 4 for names/titles/section heads, Inter for reading and UI, JetBrains Mono
  only for code and small data (dates). Chinese falls back to PingFang / Noto Sans SC.
- Articles: one ~42rem column, 17px / 1.75 (zh 1.85), metadata card under the title, sticky
  "On this page" TOC from 1200px, code frames with copy buttons; KaTeX keeps its own faces.
- Motion: a short staggered fade-up on entry, hover micro-interactions, and the Arbora decoding
  animation. Nothing loops except that figure; everything is static under reduced motion.
- Gone: boot sequence, token-stream hero, `$` prompts, path breadcrumb, status-bar footer, ⌘K.

Preserve:

- The content model, routes, MDX authoring workflow, CI, and GitHub Pages deployment.
- Research focus data in `src/data/profile.ts` (efficient LLM inference, agentic systems, AI for
  condensed matter physics) — user-provided, keep truthful.

## Non-Negotiables

- Do not add fake Publications, Projects, CV, or research-output sections.
- No decorative gimmicks (terminal cosplay, glow, looping background effects, typing effects).
- Do not use a generic UI kit.
- Do not break `/HomePage/` base-path deployment (until the owner approves self-hosting).
- Do not rely on client-side JavaScript for core content (theme toggle, TOC scrollspy, code copy,
  and the stats map are enhancements only).
- Do not hide weak content behind decorative graphics.
- Keep WCAG AA contrast in both themes and `prefers-reduced-motion` compliance (static final
  states, not sped-up motion).

## Current Production State

Production URL:

```txt
https://ryanw0608.github.io/HomePage/
```

The latest deployment succeeded after enabling GitHub Pages Source = GitHub Actions and allowing `master` in the `github-pages` environment branch rules.

## Suggested First Action

**2026-12-11 owner decisions (override older sections below and in the handoff doc):**

- Studio (`/studio/` web editor) is **removed for good** — the site has no note-editing
  feature. Notes are written locally as MDX (`npm run new:paper`) and published by push.
- Course notes, the learning map, ⌘K search (Pagefind), and the GLM site agent (overview +
  weekly digest) are **removed**. The only content collection is `paper-reading`.
- **Publications** are live data in `src/data/publications.ts` (Arbora, arXiv:2611.38735, with
  the lab README's light/dark animated figure). Venue stays "arXiv preprint" until acceptance.
- Visitor statistics (`/stats/`) **must be kept**.
  Until `site.siteApi` is set the page shows the author's Sydney location and a local clock comparison (`noindex`).
- Visual direction is being redone: owner finds Terminal Luxe "浮夸但不高级". Wanted: refined,
  comfortable reading experience; tasteful, purposeful animation is fine (not required to be
  quiet). Read the top section of `docs/handoff/claude-code-handoff.md` for the current state.

## Authoring & Automation Surfaces

- No web editor (Studio removed 2026-12-11). Schemas live in `src/lib/schema/frontmatter.ts`,
  the paper-note template in `src/lib/templates.mjs`.
- Analytics: fully first-party + live visitor world map at `/stats/` (terminal dot-matrix,
  real-time online count). An inline beacon in `SiteShell.astro` (gated on `site.siteApi`) posts
  to the `site-api` Cloudflare Worker (`workers/site-api/`), which stores events in Cloudflare
  Analytics Engine and serves the map's queries.
  No cookies; daily-salted visitor hash. Owner setup: `docs/admin-setup.md` → Visitor Statistics.

## Content System Rules

- MDX components are injected globally via `src/components/mdx/index.ts` — notes never import them.
- Taxonomy keys (`src/data/taxonomy.ts`) are strict enums; register new tags/areas there
  first or the build fails (intended).
- Frontmatter schemas: edit `src/lib/schema/frontmatter.ts` (consumed by content.config.ts) —
  never fork field definitions.
- Visibility: `draft: true` = WIP never built; `visibility: unlisted` = URL-only (excluded from
  indexes/RSS/sitemap/robots); `visibility: private` = never built.
- Language policy: paper deep-dives zh with a mandatory English `tldr`.
- Paper verdict fields (`rating`/`recommendation`/`reproducible`) live in frontmatter and render
  automatically — never hand-write a `<Verdict>` in a paper note.
- Scaffold new notes with `npm run new:paper`.
- `format: "html"` notes are paper readings imported from the owner's generated HTML
  (`npm run import-reading -- <slug> <file.html>` → `src/readings/<slug>/`, images in
  `public/paper-reading/<slug>/img/`) and rendered by `ReadingLayout` with site chrome and
  `src/styles/reading.css`; the `.mdx` keeps only frontmatter. Never hand-edit the imported files;
  re-import instead. The owner does not want these pages given a special name in the UI.
