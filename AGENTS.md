# Repository Guidelines

## Current Project State

This repository contains a working Astro academic homepage for Yongzhe Wang (master's student in computer science at the University of Sydney, FutureMLS Lab). It builds, deploys to GitHub Pages, and has typed MDX and imported-HTML paper-reading routes. The active visual direction is the refined academic homepage described in `CLAUDE.md` (Current Mandate) and the Frontend Quality Bar section below.

Canonical handoff for the next agent: `docs/handoff/claude-code-handoff.md`.

## Project Structure & Module Organization

- `src/pages/` contains Astro routes: home, publications, about, 404, RSS, stats, and paper reading.
- `src/content/paper-reading/*.mdx` contains long-form authored content (or, with `format: "html"`, only metadata for a paper reading imported into `src/readings/<slug>/`); `src/data/publications.ts` holds publications and news.
- `src/content.config.ts` defines Astro content collection schemas.
- `src/data/` stores profile, publications/news, and taxonomy data.
- `src/layouts/` owns page shells and article layout.
- `src/components/` owns reusable Astro components and MDX components.
- `src/styles/global.css` owns global tokens, typography, and responsive styling.
- `.github/workflows/ci.yml` runs checks/builds; `.github/workflows/deploy.yml` publishes `dist/` to Pages.
- `docs/` contains authoring, deployment, visitor-analytics setup, handoff notes, and archived 2026-07 specs/plans (`docs/archive/`).

## Authoring Content

All note-writing workflow (scaffolds, frontmatter reference, MDX component catalog, Notion export
checklist, language policy) lives in `docs/authoring.md`. Scaffold with `npm run new:paper`;
taxonomy keys must be registered in `src/data/taxonomy.ts` before use.

## Build, Test, and Development Commands

- `npm ci` installs locked dependencies.
- `npm run dev` starts local Astro development.
- `npm run check` runs Astro and TypeScript validation.
- `npm run build` runs `astro check`, then builds static output into `dist/`.
- `npm run preview` serves the built site locally.
- `git diff --check` catches whitespace and patch formatting errors before commit.

Use Node 24 for parity with GitHub Actions.

## Coding Style & Naming Conventions

Use TypeScript, Astro, and MDX. Keep route names and public slugs ASCII kebab-case. Content titles may be English, Chinese, or mixed, but URLs stay stable and ASCII. Prefer small components with clear ownership: layouts own structure, components own UI pieces, data files own typed site data, and MDX owns prose.

Do not add a generic UI kit. The visual system must be custom enough to signal serious engineering craft.

## Frontend Quality Bar

The active visual direction (owner decision 2026-12-11, replacing Terminal Luxe) is a **refined
academic homepage**: system-following light/dark themes, Source Serif 4 display type, Inter for
reading, JetBrains Mono only for code and small data, one teal accent, generous whitespace, and
short purposeful motion (entry fade-up, hover feedback, the Arbora figure animation). See the
Current Mandate section of `CLAUDE.md` for the full list.

Core content must render without JavaScript; all motion respects `prefers-reduced-motion` with static
final states; both themes pass WCAG AA.

## Testing Guidelines

Before reporting completion, run:

```bash
npm run check
npm run build
git diff --check
```

For visual work, also verify desktop and mobile screenshots, main routes under `/HomePage/`, keyboard focus states, reduced motion, and JavaScript-disabled readability for index and article pages.

## Deployment Notes

Production URL: `https://ryanw0608.github.io/HomePage/`.

Astro is configured as a GitHub Pages project site with `site: "https://ryanw0608.github.io"`, `base: "/HomePage/"`, and `trailingSlash: "always"`. Pages Source is GitHub Actions. The `github-pages` environment allows deployments from `master` and `homepage-foundation`.

## Commit & Pull Request Guidelines

Use concise imperative commits such as `Improve homepage visual design` or `Document Claude handoff`. Keep commits focused. PRs or handoffs should include summary, verification commands, screenshots for visual changes, and any remaining risks.

## Agent-Specific Instructions

Claude Code should read `CLAUDE.md` and `docs/handoff/claude-code-handoff.md` before changing files. Do not use Fable for sub-agents or large workflow fan-out in this project. Prefer Opus 4.8 or a cheaper non-Fable tier for mechanical review tasks. Keep sub-agent fan-out small unless the user explicitly approves a larger run.
