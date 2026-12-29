# Homepage guide

Read `AGENTS.md` and [the current handoff](docs/handoff/claude-code-handoff.md) before making changes.
The handoff covers host restrictions, permissions, deployment and decisions that affect the site.

## Current Mandate

Keep the academic homepage readable on phones and desktops. Preserve the warm paper and ink
palette, one teal accent, Source Serif 4 headings, Inter body text and JetBrains Mono for small
data and code. Chinese uses PingFang or Noto Sans SC where available. KaTeX keeps its own faces.

- Auto follows the device colour scheme, including without JavaScript. Preserve Light and Dark.
- Keep core content and anchor links usable without scripts. Aim for WCAG AA contrast, clear focus
  and 44px touch targets. Do not add a generic UI kit, typing effects or looping backgrounds.
- Use motion to show selection, opening or confirmation. Shared durations and curves live in
  `src/styles/global.css`. Reduced motion shows final states, including the Arbora figure.
- Keep profile and research claims accurate. Never invent projects, publications or CV entries.
- Do not record reading progress. Keep display preferences and stable anchors. Imported HTML
  readings use the same public labels as other notes.

## Working on the site

- [Authoring](docs/authoring.md) covers MDX, the component catalogue, language rules, visibility,
  taxonomy and HTML imports. Change the original HTML and reimport. Never hand-edit `src/readings/`.
- [Deployment](docs/deployment.md) covers the `/HomePage/` base path and route checks.
  A push to `master` publishes the site. Ask Ryan before each push.
- [Analytics](docs/admin-setup.md) covers the separate visitor Worker. Keep the visitor map and
  first-party beacon intact.
