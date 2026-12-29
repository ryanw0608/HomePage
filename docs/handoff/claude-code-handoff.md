# Homepage handoff

The working directory is `~/sites/homepage`. GitHub Actions publishes
[`ryanw0608/HomePage`](https://github.com/ryanw0608/HomePage) to
[GitHub Pages](https://ryanw0608.github.io/HomePage/) from `master`.

## Operating limits

- Ask Ryan before each push, branch deletion or GitHub settings change. Keep the legacy
  `agent/*` pull requests, `agent-error-log` branch, CMS app, `cms-auth` Worker and unused
  Zhipu secret untouched. Self-hosting is unapproved. Leave the host proxy and ports alone.
- On Contabo and the work host, stick to editing, Git, management, documentation and lightweight
  browser or PDF rendering. The original Contabo setup requires permission before the first
  `npm ci`, `astro build` or `npm run dev`. Use the project compute server for tests, CPU checks,
  data processing, training, inference, evaluation, models and large installations. Wait for
  resources or ask Ryan if the classification is unclear.
- Site changes need only a Pages build. The production `SITE_API` repository variable enables
  first-party analytics. Without it, local `/stats/` displays Sydney and local clocks and is
  excluded from indexing. Keep the Worker and its credentials separate. Its deployment is manual.

## Current behaviour

- **2026-12-11** Ryan chose the academic design in [CLAUDE.md](../../CLAUDE.md) and retired
  Studio, courses, the learning map, Pagefind and the GLM site agent. The only collection is
  `paper-reading`. Keep Arbora listed as an arXiv preprint until acceptance.
- **2026-12-16** Auto follows live changes to `prefers-color-scheme`. Light and Dark are pinned
  with `yw-theme-v2`. Auto removes the pin. The homepage selects a local Quadrangle illustration
  for each theme. Arbora links to its detail page and figure, which has a static view.
- **2026-12-29** Ryan requested removal of reading history. Only explicit display preferences
  persist in the reader. Preserve section and paragraph links, citation previews, figure zoom
  and folding of mobile notes. Use `dloop` to preview an imported reading. The retired Attention
  example remains in `~/reading/attention/`.
- `astro.config.mjs` owns the site address and base. CSS is inlined for cached pages.
  `/rss/` previews the feed at `/rss.xml`. Keep the [deployment checklist](../deployment.md)
  and [analytics guide](../admin-setup.md) handy.

The [July handoff](archive-2026-07.md) and [archived plans](../archive/) are historical.
Ryan clarified on 2026-12-12 that the old Fable quota advice does not apply.
