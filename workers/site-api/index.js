/*
 * site-api — first-party analytics for the homepage:
 *
 *   GET /health            configuration readiness, no analytics reads or writes.
 *
 *   POST /collect          traffic beacon sent by the site itself. Stores one
 *                          Analytics Engine data point per accepted beacon
 *                          (blob layout below). Requests are dropped silently
 *                          (204) unless: Origin equals ALLOWED_ORIGIN, the
 *                          user agent does not look like a bot, the body is a
 *                          JSON object of at most BODY_MAX (2 KB), type is
 *                          "view" or "ping", path is under PATH_PREFIX, and
 *                          the rate limits allow the write. Returns 503 until
 *                          HASH_SALT is set.
 *
 *   GET  /stats/:metric    public read-only queries over the collected data
 *                          (summary | countries | pages | referrers | active),
 *                          cached in-memory 300s (active: 60s), upstream
 *                          failures for FAIL_TTL seconds; concurrent cache
 *                          misses share one upstream query. CORS-locked to
 *                          the site. (Not caches.default — the Cache API is a
 *                          no-op on *.workers.dev hosts.)
 *
 * What the /collect checks stop, and what they do not. The Origin check only
 * stops other sites' pages: a scripted client can send any Origin and any
 * user agent. Field validation keeps the stored strings page- and
 * hostname-shaped. Writes are rate limited in each isolate (see allowWrite)
 * per visitor id, per network (ip, or IPv6 /64, whatever the user agent) and
 * in distinct visitor ids per network, plus per network in each Cloudflare
 * location if the COLLECT_LIMITER binding is configured. That caps a flood
 * from one client in each isolate it reaches, also when it rotates its user
 * agent. It does not make the numbers tamper-proof: one network can add up to
 * VISITORS_PER_NETWORK made-up visitor ids a minute in each isolate it
 * reaches, and many ips can add more, so "visitors" and "online now" are
 * best-effort counts. The path check only looks at the shape of a path, and
 * GitHub Pages serves 404.html at any url, so the beacon on the 404 page must
 * not report location.pathname (src/layouts/SiteShell.astro) or made-up paths
 * reach "Top pages". Every request, dropped or not, counts toward the Workers
 * daily request limit (100,000 a day on Workers Free); no check inside the
 * Worker can protect that.
 *
 * Blob layout (one data point per accepted beacon):
 *   blob1 type      "view" | "ping"
 *   blob2 path      e.g. /HomePage/paper-reading/<slug>/ (validated, <= 128 chars)
 *   blob3 referrer  external hostname only ("" for direct / own site / invalid)
 *   blob4 country   request.cf.country, set by Cloudflare
 *   blob5 visitor   daily visitor hash (see requestKeys)
 *   blob6 (unused)  always "". Older beacons sent a per-tab `sid`; it is
 *                   still accepted but discarded. Kept as an empty blob so
 *                   the 6-blob layout stays stable.
 *
 * Privacy: no cookies. The visitor id is the first 64 bits of
 * SHA-256(HASH_SALT | UTC date | ip | user-agent); the raw ip and user agent
 * are not written to Analytics Engine. As long as HASH_SALT is a long random
 * secret, the id cannot be brute-forced back to an ip+ua, and ids from
 * different UTC days cannot be matched to each other. The salt itself is
 * static, so whoever holds HASH_SALT could recompute the id of a known ip+ua
 * for a given day: the id is pseudonymous, not anonymous. Visitors sharing an
 * ip and browser (same NAT, same UA) count as one.
 * The rate limiter keeps, in isolate memory only, the visitor id and a
 * network key (the same kind of salted daily hash, over the ip or its IPv6
 * /64, without the user agent) of each recent writer, and the times of their
 * writes in the last minute. A sweep drops writers whose last write is over a
 * minute old; sweeps run on incoming beacons, at most once a minute. So while
 * beacons keep arriving, an entry lasts one to two minutes after that
 * visitor's last beacon; an isolate that stops getting beacons keeps its
 * entries until Cloudflare recycles it. If COLLECT_LIMITER is configured, the
 * network key is also passed to Cloudflare's rate-limiting service.
 * Workers invocation logs (which would record request headers, including the
 * client ip) are turned off in wrangler.toml; the console.error lines below
 * log no ip or ua.
 *
 * Bindings (wrangler.toml):
 *   TRAFFIC          Analytics Engine dataset `homepage_traffic`
 *   COLLECT_LIMITER  optional Workers Rate Limiting binding, keyed by the
 *                    network key (commented out in wrangler.toml); used only
 *                    when present
 *
 * Environment (Cloudflare dashboard → Settings → Variables and Secrets):
 *   CF_ACCOUNT_ID   (secret)  Cloudflare account id (for the Analytics SQL API).
 *                             A secret rather than a dashboard text variable:
 *                             wrangler deploys replace dashboard text vars.
 *   CF_API_TOKEN    (secret)  API token with permission "Account Analytics: Read"
 *                             (preferably an account API token; see wrangler.toml)
 *   HASH_SALT       (secret)  long random string; salts the daily visitor hash.
 *                             Required: /collect answers 503 without it.
 *   ALLOWED_ORIGIN  ([vars], default https://ryanw0608.github.io)
 *   PATH_PREFIX     ([vars], default /HomePage/) the site's base path
 */

const DATASET = "homepage_traffic";

// Seconds a stats result is cached per isolate (also sent as max-age). The
// 30-day numbers barely move within minutes. With these TTLs a /stats/ tab
// left open costs one isolate 1,440 "active" + 4 x 288 other queries a day
// (2,592), against the Workers Free allowance of 10,000 Analytics Engine read
// queries a day (each SQL API call is one).
const STATS_TTL = { active: 60, default: 300 };
const FAIL_TTL = 15; // seconds a failed upstream query is cached
const QUERY_TIMEOUT_MS = 10_000; // an upstream query is aborted after this
const METRICS = new Set(["summary", "countries", "pages", "referrers", "active"]);

const BOT_RE = /bot|crawl|spider|slurp|preview|headless|lighthouse|scrape|python-requests|curl\//i;

// A real beacon body is ~100-300 bytes ({type, path, referrer}).
const BODY_MAX = 2048;
const PATH_MAX = 128;
const PATH_REST_RE = /^[a-z0-9/_-]*$/; // lowercase slugs after PATH_PREFIX (no dots: no page has one)
const HOST_MAX = 128;
const HOST_RE = /^[a-z0-9-]+(?:\.[a-z0-9-]+)*$/; // URL() already lowercases + punycodes

// In-isolate rate limits over a rolling minute (see allowWrite). The beacon
// sends one "view" per page load and one "ping" per minute per visible tab,
// so one reader stays far below RATE_PER_VISITOR, and a shared NAT (a lab, a
// campus network) stays under the per-network limits unless more than
// VISITORS_PER_NETWORK of its people use the site in the same minute.
// Beacons over a limit are only not counted; the page is not affected.
const RATE_WINDOW_MS = 60_000;
const RATE_PER_VISITOR = 30; // writes per visitor id (ip + ua)
const RATE_PER_NETWORK = 120; // writes per network (ip, or IPv6 /64), any ua
const VISITORS_PER_NETWORK = 20; // distinct visitor ids per network
const RATE_MAX_NETWORKS = 5000; // bounds memory; new networks are refused while full

const GENERIC_502 = { error: "temporarily unavailable" };

function allowedOrigin(env) {
  return env.ALLOWED_ORIGIN || "https://ryanw0608.github.io";
}

function pathPrefix(env) {
  return env.PATH_PREFIX || "/HomePage/";
}

function corsHeaders(env, extra = {}) {
  return {
    "access-control-allow-origin": allowedOrigin(env),
    "access-control-allow-methods": "GET, POST, OPTIONS",
    "access-control-allow-headers": "content-type",
    ...extra
  };
}

function json(env, body, status = 200, cacheSeconds = 0) {
  return new Response(JSON.stringify(body), {
    status,
    headers: corsHeaders(env, {
      "content-type": "application/json",
      ...(cacheSeconds ? { "cache-control": `public, max-age=${cacheSeconds}` } : {})
    })
  });
}

function noContent(env) {
  return new Response(null, { status: 204, headers: corsHeaders(env) });
}

// Fixed body for every 502; the detail goes to console.error (Workers Logs).
function badGateway(env) {
  return json(env, GENERIC_502, 502);
}

/* ---------------------------------------------------------------- collect */

async function hash64(text) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)]
    .slice(0, 8)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

// The network a client ip belongs to, for rate limiting: IPv4 as is, IPv6
// cut to its /64. One IPv6 host usually has a whole /64 to pick addresses
// from, so per-address buckets would be easy to dodge.
function networkOf(ip) {
  if (!ip.includes(":") || ip.includes(".")) return ip; // IPv4 (or IPv4-mapped)
  const [head, tail] = ip.split("::");
  const left = head ? head.split(":") : [];
  let groups = left;
  if (tail !== undefined) {
    const right = tail ? tail.split(":") : [];
    const zeros = Array(Math.max(0, 8 - left.length - right.length)).fill("0");
    groups = [...left, ...zeros, ...right];
  }
  const prefix = groups.slice(0, 4).map((g) => g.toLowerCase().replace(/^0+(?=.)/, ""));
  return `${prefix.join(":")}::/64`;
}

// Visitor id (stored as blob5) and network key (rate limiting only). Both are
// salted, date-scoped hashes; see "Privacy" in the header comment. Only
// called once HASH_SALT is known to be set.
async function requestKeys(env, request) {
  const ip = request.headers.get("cf-connecting-ip") || "";
  const ua = request.headers.get("user-agent") || "";
  const day = new Date().toISOString().slice(0, 10);
  const [visitor, network] = await Promise.all([
    hash64(`${env.HASH_SALT}|${day}|${ip}|${ua}`),
    hash64(`${env.HASH_SALT}|${day}|net|${networkOf(ip)}`)
  ]);
  return { visitor, network };
}

// Returns the path if it is a page path of this site, else "".
function cleanPath(env, value) {
  if (typeof value !== "string" || value.length > PATH_MAX) return "";
  const prefix = pathPrefix(env);
  if (!value.startsWith(prefix)) return "";
  return PATH_REST_RE.test(value.slice(prefix.length)) ? value : "";
}

// Returns the referrer's hostname (without www.) if it is a syntactically
// valid external hostname, else "".
function cleanReferrer(env, value) {
  if (typeof value !== "string" || !value) return "";
  try {
    const host = new URL(value).hostname.replace(/^www\./, "");
    const ownHost = new URL(allowedOrigin(env)).hostname;
    if (host === ownHost || host.length > HOST_MAX || !HOST_RE.test(host)) return "";
    return host;
  } catch {
    return ""; // not a URL
  }
}

// Best-effort limiter, per isolate only (Cloudflare runs many), so it caps a
// flood from one client in each isolate, not a distributed one.
// network key -> Map(visitor id -> times (ms) of accepted writes in the window)
const recentWrites = new Map();
let lastSweep = 0;

// Drops writers whose last accepted write is older than the window, and
// networks left without writers.
function sweepRecentWrites(cutoff) {
  for (const [network, visitors] of recentWrites) {
    for (const [visitor, stamps] of visitors) {
      if (stamps[stamps.length - 1] <= cutoff) visitors.delete(visitor);
    }
    if (visitors.size === 0) recentWrites.delete(network);
  }
}

function allowWrite(network, visitor) {
  const now = Date.now();
  const cutoff = now - RATE_WINDOW_MS;
  if (now - lastSweep >= RATE_WINDOW_MS) {
    sweepRecentWrites(cutoff);
    lastSweep = now;
  }

  if (!recentWrites.has(network) && recentWrites.size >= RATE_MAX_NETWORKS) {
    // Full of live networks (many ips at once): refuse new ones until the
    // next sweep rather than grow, or reset everyone's limits.
    return false;
  }
  const visitors = recentWrites.get(network) || new Map();
  let networkWrites = 0;
  for (const [v, stamps] of visitors) {
    const live = stamps.filter((t) => t > cutoff);
    if (live.length) {
      visitors.set(v, live);
      networkWrites += live.length;
    } else {
      visitors.delete(v);
    }
  }
  const mine = visitors.get(visitor) || [];
  if (mine.length >= RATE_PER_VISITOR || networkWrites >= RATE_PER_NETWORK) return false;
  if (mine.length === 0 && visitors.size >= VISITORS_PER_NETWORK) return false;

  // Only accepted writes are recorded.
  mine.push(now);
  visitors.set(visitor, mine);
  recentWrites.set(network, visitors);
  return true;
}

async function handleCollect(env, request) {
  if (!env.TRAFFIC || !env.HASH_SALT) return json(env, { error: "collect not configured" }, 503);

  // Beacons always carry the Origin header cross-origin; anything else
  // (other sites, most bots) is dropped without error.
  if (request.headers.get("origin") !== allowedOrigin(env)) return noContent(env);
  if (BOT_RE.test(request.headers.get("user-agent") || "")) return noContent(env);

  // Oversized or non-JSON bodies are not ours. (sendBeacon sends a string
  // body as text/plain, so the content-type header is not checked.)
  if (Number(request.headers.get("content-length")) > BODY_MAX) return noContent(env);
  const text = await request.text();
  if (text.length > BODY_MAX) return noContent(env);
  let payload;
  try {
    payload = JSON.parse(text);
  } catch {
    return noContent(env);
  }
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return noContent(env);

  const type = payload.type;
  if (type !== "view" && type !== "ping") return noContent(env);
  const path = cleanPath(env, payload.path);
  if (!path) return noContent(env);
  const referrer = cleanReferrer(env, payload.referrer);
  // payload.sid (sent by older beacons) is ignored; see blob6.

  const country = request.cf?.country || "";
  const { visitor, network } = await requestKeys(env, request);

  if (!allowWrite(network, visitor)) return noContent(env);
  if (env.COLLECT_LIMITER) {
    // Optional Workers Rate Limiting binding: per network, approximate, and
    // per Cloudflare location, but shared by every isolate in that location.
    // If the call itself fails, rely on the in-isolate limits above rather
    // than drop the beacon.
    try {
      const { success } = await env.COLLECT_LIMITER.limit({ key: network });
      if (!success) return noContent(env);
    } catch (err) {
      console.error("collect: COLLECT_LIMITER.limit failed", err);
    }
  }

  env.TRAFFIC.writeDataPoint({
    blobs: [type, path, referrer, country, visitor, ""],
    doubles: [1],
    indexes: [visitor]
  });
  return noContent(env);
}

/* ------------------------------------------------------------------ stats */

async function sql(env, query) {
  const res = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${env.CF_ACCOUNT_ID}/analytics_engine/sql`,
    {
      method: "POST",
      headers: { authorization: `Bearer ${env.CF_API_TOKEN}` },
      body: `${query} FORMAT JSON`,
      signal: AbortSignal.timeout(QUERY_TIMEOUT_MS)
    }
  );
  // The message is only logged (console.error), never returned to callers.
  if (!res.ok) throw new Error(`analytics sql ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const out = await res.json();
  if (!Array.isArray(out?.data)) throw new Error("analytics sql: missing rows");
  return out.data;
}

// Blob layout: see the header comment (blob5 visitor hash, blob6 unused).
// Event count = sum of _sample_interval (Analytics Engine may sample under
// heavy load).
const VIEWS_30D = `FROM ${DATASET} WHERE timestamp > NOW() - INTERVAL '30' DAY AND blob1 = 'view'`;

// Top-10 lists are sorted and cut in SQL (ORDER BY y DESC LIMIT 10); this
// normalises the row shape. The slice is only a guard in case upstream ever
// returns more.
function topRows(rows, xKey) {
  return rows.map((r) => ({ x: String(r[xKey] ?? ""), y: Number(r.y) || 0 })).slice(0, 10);
}

async function queryMetric(env, metric) {
  if (metric === "active") {
    // Distinct visitor hashes seen in the last 5 minutes (views + pings).
    // The hash is date-scoped, so a visitor active across UTC midnight can
    // count twice for those few minutes.
    const rows = await sql(
      env,
      `SELECT blob5 AS v FROM ${DATASET} WHERE timestamp > NOW() - INTERVAL '5' MINUTE AND blob5 != '' GROUP BY v LIMIT 10000`
    );
    return { visitors: rows.length };
  }
  if (metric === "summary") {
    // One query: distinct visitors = row count, pageviews = summed events.
    const rows = await sql(env, `SELECT blob5 AS v, sum(_sample_interval) AS n ${VIEWS_30D} GROUP BY v LIMIT 10000`);
    return {
      visitors: rows.length,
      pageviews: rows.reduce((total, r) => total + (Number(r.n) || 0), 0)
    };
  }
  if (metric === "countries") {
    // Distinct visitors per country: group by (country, visitor), then
    // fold rows per country here. Cloudflare's SQL reference lists
    // count(DISTINCT ...), but it has not been tried against the real API
    // in this project, so the fold stays until it is.
    const rows = await sql(env, `SELECT blob4 AS c, blob5 AS v ${VIEWS_30D} AND blob4 != '' GROUP BY c, v LIMIT 10000`);
    const byCountry = new Map();
    for (const r of rows) byCountry.set(r.c, (byCountry.get(r.c) || 0) + 1);
    return [...byCountry.entries()].map(([x, y]) => ({ x, y })).sort((a, b) => b.y - a.y);
  }
  if (metric === "pages") {
    const rows = await sql(env, `SELECT blob2 AS x, sum(_sample_interval) AS y ${VIEWS_30D} GROUP BY x ORDER BY y DESC LIMIT 10`);
    return topRows(rows, "x");
  }
  if (metric === "referrers") {
    const rows = await sql(env, `SELECT blob3 AS x, sum(_sample_interval) AS y ${VIEWS_30D} AND blob3 != '' GROUP BY x ORDER BY y DESC LIMIT 10`);
    return topRows(rows, "x");
  }
  throw new Error(`unknown metric ${metric}`); // handleStats checks METRICS first
}

// Per-isolate memory cache. caches.default would be the classic choice, but
// the Cache API is a documented no-op on *.workers.dev hosts; a module-level
// Map survives across requests within an isolate, which is enough to collapse
// the per-viewer polling into one upstream query per TTL per isolate.
// Browsers additionally honor the max-age header per client. Failures are
// cached too (FAIL_TTL), so a failing upstream is not re-queried on every
// poll. Only the known METRICS ever get an entry.
const memCache = new Map(); // metric -> { expires: epoch-ms, body } | { expires, failed: true }
const inflight = new Map(); // metric -> { started: epoch-ms, promise } while a query runs

// Starts the upstream query for `metric`, or joins the one already running in
// this isolate, so a burst of requests on a cold or just-expired entry costs
// one query. The promise settles with plain data (never a Response or
// stream), which another request may await: with the compatibility date in
// wrangler.toml, handle_cross_request_promise_resolution is on, so each
// waiting request resumes in its own context. ctx.waitUntil keeps the query
// alive if the request that started it disconnects. A running entry older
// than the query timeout (plus slack) is ignored, so a query that somehow
// never settles cannot block its metric.
function sharedQuery(env, ctx, metric, ttl) {
  const now = Date.now();
  const running = inflight.get(metric);
  if (running && now - running.started < QUERY_TIMEOUT_MS + 5_000) return running.promise;

  const entry = { started: now, promise: null };
  entry.promise = queryMetric(env, metric)
    .then(
      (body) => {
        memCache.set(metric, { expires: Date.now() + ttl * 1000, body });
        return body;
      },
      (err) => {
        console.error(`stats/${metric}: upstream query failed`, err);
        memCache.set(metric, { expires: Date.now() + FAIL_TTL * 1000, failed: true });
        throw err;
      }
    )
    .finally(() => {
      if (inflight.get(metric) === entry) inflight.delete(metric);
    });
  inflight.set(metric, entry);
  ctx.waitUntil(entry.promise.catch(() => {}));
  return entry.promise;
}

async function handleStats(env, ctx, metric) {
  if (!METRICS.has(metric)) return json(env, { error: "unknown metric" }, 404);
  if (!env.CF_ACCOUNT_ID || !env.CF_API_TOKEN) {
    return json(env, { error: "stats not configured" }, 503);
  }

  const now = Date.now();
  const hit = memCache.get(metric);
  if (hit && hit.expires > now) {
    if (hit.failed) return badGateway(env);
    // max-age = time left, so a browser never keeps a value past this cache.
    return json(env, hit.body, 200, Math.ceil((hit.expires - now) / 1000));
  }

  const ttl = STATS_TTL[metric] ?? STATS_TTL.default;
  try {
    return json(env, await sharedQuery(env, ctx, metric, ttl), 200, ttl);
  } catch {
    return badGateway(env); // already logged once in sharedQuery
  }
}

/* ------------------------------------------------------------------ entry */

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders(env) });
    }

    try {
      if (url.pathname === "/health" && request.method === "GET") {
        const ready = Boolean(env.TRAFFIC && env.HASH_SALT && env.CF_ACCOUNT_ID && env.CF_API_TOKEN);
        return json(env, { service: "site-api", ready }, ready ? 200 : 503);
      }
      if (url.pathname === "/collect" && request.method === "POST") {
        return await handleCollect(env, request);
      }
      const statsMatch = url.pathname.match(/^\/stats\/([a-z]+)\/?$/);
      if (statsMatch && request.method === "GET") {
        return await handleStats(env, ctx, statsMatch[1]);
      }
      return json(env, {
        ok: true,
        service: "site-api",
        endpoints: ["/collect", "/stats/:metric"]
      });
    } catch (err) {
      console.error(`${request.method} ${url.pathname}: unhandled error`, err);
      return badGateway(env);
    }
  }
};
