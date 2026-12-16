# Claude Code Handoff

## CURRENT — 2026-12-16 (read this first; everything below "HISTORY" is superseded where it conflicts)

**2026-12-16 theme update.** The owner wants the theme to come from the device itself, not
from a rule of the site's own. Auto now follows `prefers-color-scheme` and reacts when the
device setting changes. This replaces the 06:00 to 18:00 local-clock rule of 2026-12-15. A manual
choice is saved in `yw-theme-v2` and takes priority; choose Auto in the header to clear it.
Pins under the old `yw-theme` key are removed on load, because the earlier two-state button
could pin a theme with no way back to Auto. SiteShell sets `data-theme` before the page paints.

**2026-12-12 homepage update.** The revised homepage uses a short research introduction and
two local, AI-generated illustrations inspired by the University of Sydney Quadrangle, one per
theme. These are decorative drawings. The publication and reading thumbnails are schematic SVGs.
The homepage Arbora tree draws the accepted path once on entry and replays on hover or keyboard
focus. The legend has no pause button and keeps each label together. The paper title opens
`/publications/#arbora`, and the tree and Figure link open `/publications/#arbora-figure`.
The detailed figure retains its static view toggle. Both animations respect reduced motion. Astro embeds styles in the
HTML so that an older document can still display correctly after a Pages deployment.
About lists all three research interests. GitHub, LinkedIn and Scholar profile links open
in new tabs and warm connections on intent.
The RSS link goes to `/rss/`, with a preview of publications and public notes. Existing subscribers
keep `/rss.xml`.

**Visitor analytics is live as of 2026-12-12.** The [Worker deployment](https://github.com/ryanw0608/HomePage/actions/runs/48954471562)
and the [Pages build enabling analytics](https://github.com/ryanw0608/HomePage/actions/runs/48954649866)
both succeeded. The deployed page reads `https://site-api.wyz162536.workers.dev` through the
GitHub repository variable `SITE_API`. The Worker health endpoint and all five read-only metrics
returned HTTP 200. Local builds without `SITE_API` still show Sydney and the local clocks.
See `docs/admin-setup.md` for counting rules and the separate Worker deployment procedure.

**Reading and analytics follow-up.** The reader has a section and figure index, local reading
position, per-paragraph links, display preferences, citation previews and figure zoom controls.
See `docs/authoring.md` for the markup it expects. The manual **Deploy visitor Worker** workflow
needs Cloudflare credentials. The public `SITE_API` repository variable controls the Pages build.
Ryan clarified on 2026-12-12 that he never prohibited Fable. The old quota advice in the July
archive does not apply.

Repo now lives on the owner's contabo server at `~/sites/homepage` (clone of `ryanw0608/HomePage`).
Server rules: no heavy CPU/GPU work there; ask the owner before the first `npm ci` /
`astro build` / `npm run dev`; never run test suites there; commits fine, but ask before any push
(push to `master` = production deploy), branch deletion, or GitHub settings change.

Owner decisions this session:

- **Studio removed** (`src/studio/`, `/studio/`, `notes.json`, vitest + converter tests, the
  Worker's `/ai/chat` GLM proxy, React integration). The site has no note-editing feature.
  GitHub App + `cms-auth` Worker (external) are untouched.
- **Course notes and learning map removed.** **⌘K search (Pagefind) removed.** **GLM site agent
  removed** (overview block, `/digest/`, `scripts/agent/`, the CI `agent` job and its schedules;
  CI is now build-only). Only collection: `paper-reading`. Unused npm deps pruned (lockfile
  refreshed); `npm run build` passes on the server (~10 s).
- **Publications added**: `src/data/publications.ts` (+ `news`), `PublicationEntry.astro`,
  homepage Publications/News sections, `/publications/` page. Arbora (arXiv:2611.38735) with the
  lab README's animated figure in light/dark (`public/media/publications/arbora/`, copied from
  `FutureMLS-Lab/Arbora` `docs/assets/arbora-{light,dark}.svg`; they freeze on the final frame
  under reduced motion). Venue: "arXiv preprint" until accepted.
- Profile: email `ywan0556@uni.sydney.edu.au`, Google Scholar link added; no avatar, no CV yet.
- **Visitor statistics must stay** (`/stats/` + beacon). A frontend change only needs a Pages
  build. Keep the existing Worker, credentials and `SITE_API` setting.
- The GLM agent had failed daily since ~Aug 2026 (Zhipu 429 "余额不足", Coding Plan lapsed).
  51 open `agent/*` PRs + the `agent-error-log` branch remain on GitHub; do not close or delete
  them without the owner. The `ZHIPU_API_KEY` Actions secret is now unused.
- **Visual redesign done** (owner: Terminal Luxe was "浮夸但不高级"): refined academic look, see
  `CLAUDE.md` → Current Mandate. Verified by build + headless screenshots (desktop 1280/1400,
  mobile 390, light + dark, reduced motion) of home, publications, reading index, article, stats.
  Screenshot recipe: serve `dist/` under `/HomePage/` (e.g. symlink into a temp dir +
  `python3 -m http.server`), then the Playwright `chrome-headless-shell` in `~/.cache/ms-playwright`
  with `--no-sandbox --force-prefers-reduced-motion --blink-settings=preferredColorScheme=0|1
  --screenshot` (the browser-use MCP's Chromium crashes on this server).
- **Paper readings are imported HTML rendered by the site.** The owner's reading page for
  Attention Is All You Need (`~/reading/attention/`, reading excerpts + translation + notes; owner
  decided it may be published) *is* the entry at `/paper-reading/attention-is-all-you-need/`; the
  old short MDX note was dropped. After a Lody "master" review of the first version (pasted the
  page as-is), the owner chose the "site renders it" approach so every future reading fits the
  site with one command: `npm run import-reading` + `ReadingLayout` + `src/styles/reading.css`
  (see `docs/authoring.md` → Paper readings). The generator in `~/reading/` was not changed.
  Owner: no special name/badge for these pages in the UI; CDN reachability in China to be
  tested later (the page itself no longer loads anything external).
- **Overnight pass 2026-12-11 → 12 (owner asleep, authorized "optimize everything"; push still
  needs the owner).** Lody roles: worker1 (reading page + pipeline) and worker2 (site pages +
  design) on branches `night/worker1` / `night/worker2` in `~/sites/homepage-night/wt-*`, two
  review rounds by master (engineering) and reviewer2 (design); reports and screenshots in
  `~/sites/homepage-night/reports/` and `shots/`. Main changes:
  - Reading page: rows render on demand (`content-visibility`; phone 4× load main thread ~13 s →
    ~3 s, with longer frames on first scroll — needs a real-device check); figure zoom is a native
    `<dialog>` with a toolbar; on phones each paragraph's notes fold ("按需展开 / 全部展开");
    readable digest measure, sticky first table column on phones, equation scroll shadows, 44px
    touch targets; `Article` JSON-LD.
  - Import pipeline: element allowlist + URL rules at import, the same rules re-checked at build
    (`src/lib/schema/reading-html.mjs`); drafts/private html notes only warn.
  - Site: publication title/authors before the figure; Arbora figure static under reduced motion
    plus a "Show static figure / Play animation" toggle; `†` in a system serif (no latin-ext font);
    `/stats/` renders its unconfigured state at build time (map as one path per country, DOM
    7k → 217) and polls at the Worker's cache pace; 44px touch targets; "Rating N/5" label;
    `WebSite`/`ScholarlyArticle` JSON-LD via `jsonLd()`; shared `src/lib/paths.ts` /
    `src/lib/format.ts`; short pages fit the viewport.
  - Site address lives only in `astro.config.mjs` (`SITE`, `BASE`); robots.txt is generated;
    RSS has language, self link and the English tldr; sitemap skips `/stats/` while unconfigured.
  - Worker (`workers/site-api/`, before the deployment noted above): path/referrer validation,
    `HASH_SALT` required, rate limits, generic 502, failure caching, "online now" from visitor
    hashes; the beacon sends no session id and the 404 page reports a fixed path.
  - Workflows: least-privilege permissions, actions pinned by SHA (verified with `git ls-remote`),
    deploy only from `master` — verifiable only after a push.
  - Tried and dropped: preloading two fonts (slower FCP on throttled mobile).
- **Self-hosting on this server is proposed, not approved.** Port 443 belongs to sing-box (proxy);
  8443/9443 are also taken; 80 is free; no nginx/Caddy installed. Do not touch the proxy setup.

---

Earlier 2026-07 Studio and foundation history has been archived to [`docs/handoff/archive-2026-07.md`](archive-2026-07.md).
