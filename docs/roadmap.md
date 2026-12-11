# Roadmap

> **Updated 2026-12-11:** Earlier 2026-07 items for Sveltia/Studio web editing, ⌘K Pagefind search,
> course notes, the learning map, and the GLM site agent were retired by owner decision.
> `/publications/` and the first-party `/stats/` analytics pipeline have shipped (analytics awaits
> Worker deployment in `docs/admin-setup.md`).

Remaining candidate improvements, ranked by value ÷ effort. Content comes first — real publications
and reading notes matter more than extra chrome.

1. **Social share card (`og:image`)** — a 1200×630 static share image (clean typographic card while
   there is no portrait) so links shared in chat and timelines preview cleanly. (low-medium; needs
   owner sign-off on design)
2. **Related-notes block** — the `related` frontmatter field is already schema-validated; render a
   "see also" strip once there are multiple related paper readings. (low)
3. **RSS enhancements** — include `<language>`, `atom:link rel="self"`, and pair the English `tldr`
   with the Chinese description. (low)
4. **Print styles pass** — refine print output so paper readings double cleanly as PDF handouts.
   (low)
5. **Revisit queue** — surface notes whose `revisit` date has passed once the reading list grows.
   (low-medium, defer)
6. **Filter bar + year jump list** — add progressive-enhancement filtering at ≥6 entries / year jump
   at ≥12 entries per `docs/authoring.md`. (medium, defer until content volume justifies)
7. **Image optimization pipeline** — convert imported reading PNG figures to WebP if figure volume
   grows (requires adding `sharp` to `devDependencies`). (low-medium, defer)
