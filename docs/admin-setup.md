# Owner Setup Guide

One-time account-side steps that only Ryan can perform (agents cannot create accounts or manage secrets). Everything repository-side is already committed; the site builds and deploys cleanly while visitor statistics remain unconfigured.

> **Retired external resources (2026-12-11):** Studio (`/studio/`), Sveltia (`/admin`), and the GLM site agent have been removed from the repository. The previously created GitHub App (`HomePage CMS`, App ID 4228900) and Cloudflare Worker `cms-auth` (`cms-auth.wyz162536.workers.dev`) still exist externally — Ryan can decide whether to revoke or delete them. The `ZHIPU_API_KEY` GitHub Actions secret is also unused.

---

## Visitor Statistics (first-party, Cloudflare Analytics Engine)

The `/stats/` page (dot-matrix world map, live "online now", top countries / pages / referrers) stays in a quiet unconfigured state (`noindex`, static base map, no placeholder counts or polling) until `site.siteApi` is set. The pipeline is first-party: an inline beacon in `SiteShell.astro` posts to the `site-api` Cloudflare Worker (`workers/site-api/`), which writes events to Cloudflare Analytics Engine (free tier: ~100k writes/day, 90-day retention) and serves read-only queries for `/stats/`.

### 1. Deploy the `site-api` Worker

1. Go to `dash.cloudflare.com` → **Workers & Pages** → **Create** → **Import a repository** → select `ryanw0608/HomePage`.
2. Project name: `site-api`. **Root directory: `workers/site-api`** (required so Wrangler picks up `wrangler.toml` and the Analytics Engine binding). Deploy.
3. Note the deployed Worker URL (for example `https://site-api.<subdomain>.workers.dev`, or bind a custom domain).

### 2. Create a Cloudflare API Token

1. Prefer an **account API token**: `dash.cloudflare.com` → **Manage account → Account API tokens → Create Token → Custom token**. (A user token under My Profile → API Tokens also works, but shares the Cloudflare API rate limit with your own dashboard use; see the comment in `workers/site-api/wrangler.toml`.)
2. Name: `site-api-analytics`; Permissions: **Account · Account Analytics · Read** (nothing else); Account Resources: your account. Create and copy the token (shown once).
3. Note your **Account ID** from the Workers & Pages overview page (32-character hex string).

### 3. Configure Worker Variables & Secrets

In the `site-api` Worker → **Settings → Variables and Secrets**, set all three as type **Secret**:

- `CF_ACCOUNT_ID` = your Cloudflare Account ID. Use Secret, not Text: every deploy replaces dashboard Text variables with the `[vars]` in `wrangler.toml`, but leaves secrets alone.
- `CF_API_TOKEN` = the read-only analytics token from step 2
- `HASH_SALT` = a long random string (e.g. `openssl rand -hex 32`) that salts the daily-rotating visitor hash. **Required**: without it `/collect` answers 503 and nothing is counted.

`ALLOWED_ORIGIN` and `PATH_PREFIX` (`/HomePage/`) are set under `[vars]` in `workers/site-api/wrangler.toml`. If the site ever moves to a new base path or its own domain, change both together, or every beacon is silently dropped.

Also in `wrangler.toml`:

- `/stats/*` answers are cached for 300 s (the `active` count for 60 s); the `/stats/` page polls at the same pace.
- Workers Logs are on (for upstream-failure lines, which contain no ip or user agent); invocation logs are off, so request headers (including the visitor's ip) are not stored.
- An optional `[[ratelimits]] COLLECT_LIMITER` binding is included, commented out; uncomment it to add Cloudflare's shared per-location limit on `/collect` writes on top of the Worker's in-memory limits.

Details are in the comments of `wrangler.toml` and the header comment of `workers/site-api/index.js`.

### 4. Enable on the Site

Edit `src/lib/site.ts` and set `siteApi` to the deployed Worker URL (no trailing slash), then commit and push. That single field enables both the beacon and the live `/stats/` view (and removes `noindex` from `/stats/`).

To exclude your own browsers from being counted, run once in DevTools console on the site:

```js
localStorage.setItem("yw-notrack", "1");
```

### Key Rotation

- **Cloudflare API token (`CF_API_TOKEN`)**: roll or recreate the Account Analytics Read token under **Manage account → Account API tokens** (or **My Profile → API Tokens** if you used a user token) and update the `CF_API_TOKEN` Worker secret.
- **Hash salt (`HASH_SALT`)**: replace the `HASH_SALT` Worker secret with a new random string (daily hashes rotate cleanly without touching the repo).

---

## Local Commands

Run from the repository root:

```bash
npm ci                       # install locked dependencies
npm run dev                  # local Astro dev server
npm run check                # Astro + TypeScript check
npm run build                # astro check && astro build -> dist/
npm run preview              # serve dist/ locally under /HomePage/
npm run new:paper -- <slug> "<Title>"
                             # scaffold a new MDX paper-reading note
npm run import-reading -- <slug> <path/to/file.html>
                             # import a generated single-file HTML reading
```
