# Owner Setup Guide

Visitor statistics are optional. Configure Cloudflare access once, then use the manual GitHub Actions
workflow below to deploy the Worker. Store tokens in GitHub Actions secrets and keep them out of
source files and chat.

> **Retired external resources (2026-12-11):** Studio (`/studio/`), Sveltia (`/admin`), and the GLM site agent have been removed from the repository. The previously created GitHub App (`HomePage CMS`, App ID 4228900) and Cloudflare Worker `cms-auth` (`cms-auth.wyz162536.workers.dev`) still exist externally — Ryan can decide whether to revoke or delete them. The `ZHIPU_API_KEY` GitHub Actions secret is also unused.

---

## Visitor Statistics (first-party, Cloudflare Analytics Engine)

With `site.siteApi` empty, `/stats/` shows the author's location in Sydney and compares Sydney time with the reader's local time in the browser. The page is marked `noindex`. It requests no geolocation, sends no traffic beacon and makes no statistics requests.

Setting `site.siteApi` replaces that view with visitor statistics. An inline beacon in `SiteShell.astro` posts to the `site-api` Cloudflare Worker (`workers/site-api/`), which writes events to Cloudflare Analytics Engine and serves read-only queries for `/stats/`.

- Active visitors are distinct daily identifiers seen over the last five minutes. The other figures cover the last 30 days.
- Visitor-days count a repeat visitor once per UTC day. The map lists every returned region below it, including small regions missing from the dot grid. Pages and referring sites are ranked by page views.
- Hong Kong falls between samples on the world grid. Its region marker appears only when the Worker returns positive activity for `HK`. The marker represents the region and conveys no individual location.
- Each metric refreshes independently. A transient failure gets one retry after 30 seconds. Hidden tabs pause polling. Counts may be incomplete when the Worker reaches its 10,000-group query limit.

### GitHub Actions setup

The manual **Deploy visitor Worker** workflow runs on `master`. A push alone never publishes a Worker.
Enable Workers Analytics Engine and register a workers.dev subdomain on the Cloudflare account first.
In GitHub, open **Settings → Secrets and variables → Actions** and add three repository secrets.

| Secret | Value |
| --- | --- |
| `CLOUDFLARE_ACCOUNT_ID` | 32-character Cloudflare account ID |
| `CLOUDFLARE_API_TOKEN` | Worker deployment token scoped to this account with Workers Scripts edit access |
| `CF_ANALYTICS_TOKEN` | Separate token with Account Analytics read access only |

Run **Actions → Deploy visitor Worker → Run workflow**. The workflow checks the subdomain and
read access, generates a random salt on first install, deploys the Worker and checks `/health`.
The health check confirms binding presence. A first real visit is needed to verify end-to-end data.
If another `site-api` already exists, confirm ownership before starting the workflow.

To start counting, set the **repository variable** `SITE_API` to the public HTTPS origin in the workflow
summary and run **Deploy GitHub Pages** on `master`. Delete that variable and rebuild Pages to stop
counting. Never put a secret into `SITE_API`. Local builds default to disabled.

[Cloudflare deployment guidance](https://developers.cloudflare.com/workers/ci-cd/external-cicd/github-actions/) ·
[Analytics read access](https://developers.cloudflare.com/analytics/analytics-engine/sql-api/)

### Manual setup

#### 1. Deploy the `site-api` Worker

1. Go to `dash.cloudflare.com` → **Workers & Pages** → **Create** → **Import a repository** → select `ryanw0608/HomePage`.
2. Project name: `site-api`. **Root directory: `workers/site-api`** (required so Wrangler picks up `wrangler.toml` and the Analytics Engine binding). Deploy.
3. Note the deployed Worker URL (for example `https://site-api.<subdomain>.workers.dev`, or bind a custom domain).

#### 2. Create a Cloudflare API Token

1. Prefer an **account API token**: `dash.cloudflare.com` → **Manage account → Account API tokens → Create Token → Custom token**. (A user token under My Profile → API Tokens also works, but shares the Cloudflare API rate limit with your own dashboard use; see the comment in `workers/site-api/wrangler.toml`.)
2. Name: `site-api-analytics`; Permissions: **Account · Account Analytics · Read** (nothing else); Account Resources: your account. Create and copy the token (shown once).
3. Note your **Account ID** from the Workers & Pages overview page (32-character hex string).

#### 3. Configure Worker Variables & Secrets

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

#### 4. Enable on the Site

Set the GitHub repository variable `SITE_API` to the deployed Worker origin and rebuild Pages.
This enables both the beacon and the live `/stats/` view and removes `noindex` from `/stats/`.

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
