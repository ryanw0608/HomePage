# Claude Code Handoff

Read this file first, then read:

1. `AGENTS.md`
2. `docs/handoff/claude-code-handoff.md`
3. `docs/authoring.md` (content workflow — most day-to-day work starts here)
4. `docs/deployment.md`

## Current Mandate

On 2026-07-06 the user explicitly chose a **Terminal Luxe** visual direction (overriding the earlier
anti-terminal guidance in older docs): dark-first, all-monospace (JetBrains Mono), boot sequence on the
homepage, prompt-path breadcrumb, status-bar footer, `⌘K` command palette with Pagefind search, and a
speculative-decoding token-stream hero. Quality bar is Warp/Ghostty/Linear-grade modern terminal — sharp
and matte, no CRT/scanline/glow kitsch, no typewriter-everything, `$` prompts only where a real
command→output metaphor holds (homepage sections, `ls` indexes, code frames, 404).

Preserve:

- The stable content model, routes, MDX authoring workflow, CI, and GitHub Pages deployment.
- Long-form article readability (mono 1rem/1.75, 68ch measure; KaTeX keeps its own faces).
- Research focus data in `src/data/profile.ts` (efficient LLM inference, agentic systems, AI for
  condensed matter physics) — user-provided, keep truthful.

## Non-Negotiables

- Do not add fake Publications, Projects, CV, or research-output sections.
- Do not degrade the terminal aesthetic into CRT cosplay (scanlines, glow, ASCII banners, green-on-black
  body text, per-character typing everywhere).
- Do not use a generic UI kit.
- Do not break `/HomePage/` base-path deployment.
- Do not rely on client-side JavaScript for core content (boot/hero/palette are enhancements only).
- Do not hide weak content behind decorative graphics.
- Keep WCAG AA contrast and `prefers-reduced-motion` compliance (static final states, not sped-up motion).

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
- Course notes and the learning map are **removed**. Collections left: `paper-reading`, `digest`.
- **Publications** are live data in `src/data/publications.ts` (Arbora, arXiv:2611.38735, with
  the lab README's light/dark animated figure). Venue stays "arXiv preprint" until acceptance.
- Visitor statistics (`/stats/`) **must be kept**.
- Visual direction is being redone: owner finds Terminal Luxe "浮夸但不高级". Wanted: refined,
  comfortable reading experience; tasteful, purposeful animation is fine (not required to be
  quiet). Read the top section of `docs/handoff/claude-code-handoff.md` for the current state.

## Authoring & Automation Surfaces

- No web editor (Studio removed 2026-12-11). Schemas live in `src/lib/schema/frontmatter.ts`,
  the paper-note template in `src/lib/templates.mjs`.
- Site agent: `agent` job in `.github/workflows/ci.yml` + `scripts/agent/` — GLM (Zhipu API) refreshes
  `src/data/overview.json` daily and writes `/digest/` weekly, always via reviewed PRs, always
  derived from committed notes only. Requires `ZHIPU_API_KEY` Actions secret.
- Analytics: fully first-party + live visitor world map at `/stats/` (terminal dot-matrix,
  real-time online count). An inline beacon in `SiteShell.astro` (gated on `site.siteApi`) posts
  to the `site-api` Cloudflare Worker (`workers/site-api/`), which stores events in Cloudflare
  Analytics Engine and serves the map's queries.
  No cookies; daily-salted visitor hash. Owner setup: `docs/admin-setup.md` Part B.

## Content System Rules

- MDX components are injected globally via `src/components/mdx/index.ts` — notes never import them.
- Taxonomy keys (`src/data/taxonomy.ts`) are strict enums; register new tags/areas there
  first or the build fails (intended).
- Frontmatter schemas: edit `src/lib/schema/frontmatter.ts` (consumed by content.config.ts) —
  never fork field definitions.
- Visibility: `draft: true` = WIP never built; `visibility: unlisted` = URL-only (excluded from
  indexes/RSS/Pagefind/robots); `visibility: private` = never built. Agent summarizes public only.
- Language policy: paper deep-dives zh with a mandatory English `tldr`.
- Paper verdict fields (`rating`/`recommendation`/`reproducible`) live in frontmatter and render
  automatically — never hand-write a `<Verdict>` in a paper note.
- Scaffold new notes with `npm run new:paper`.

## Model Policy

Do not use Fable for sub-agents or Workflow sub-agents. Prefer Opus 4.8 (`claude-opus-4-8`) for design/frontend judgment and a cheaper non-Fable tier for mechanical checks.
