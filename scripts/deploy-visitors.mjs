// Used only by the manually dispatched visitor Worker workflow.
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { appendFile, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const { CLOUDFLARE_ACCOUNT_ID: account, CLOUDFLARE_API_TOKEN: deploy, CF_ANALYTICS_TOKEN: analytics } = process.env;
if (!/^[a-f0-9]{32}$/i.test(account ?? "") || !deploy || !analytics || deploy === analytics) {
  throw new Error("Set CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_API_TOKEN and a separate read-only CF_ANALYTICS_TOKEN.");
}

const base = `https://api.cloudflare.com/client/v4/accounts/${account}`;
async function cloudflare(path, token, body) {
  const response = await fetch(base + path, {
    method: body ? "POST" : "GET",
    headers: { authorization: `Bearer ${token}` },
    body,
    signal: AbortSignal.timeout(15_000)
  });
  if (!response.ok) throw new Error(`Cloudflare ${path} returned HTTP ${response.status}. Check token permissions.`);
  const data = await response.json();
  if (data.success === false) throw new Error(`Cloudflare rejected ${path}.`);
  return data;
}

// Check the account and read permission before publishing. The traffic dataset
// may not exist until the first real visit, so don't query it or send a fake view.
const { result: { subdomain } } = await cloudflare("/workers/subdomain", deploy);
if (!subdomain || !/^[a-z0-9-]+$/.test(subdomain)) throw new Error("Set up a workers.dev subdomain first.");
const probe = await cloudflare("/analytics_engine/sql", analytics, "SELECT 1 AS ready FORMAT JSON");
if (Number(probe.data?.[0]?.ready) !== 1) throw new Error("Analytics Engine read check failed.");

const { result: scripts } = await cloudflare("/workers/scripts", deploy);
const secrets = { CF_ACCOUNT_ID: account, CF_API_TOKEN: analytics };
if (scripts.some((script) => script.id === "site-api")) {
  const { result } = await cloudflare("/workers/scripts/site-api/secrets", deploy);
  const keys = new Set(result.map((secret) => secret.name));
  if (!["HASH_SALT", "CF_ACCOUNT_ID", "CF_API_TOKEN"].every((name) => keys.has(name))) {
    throw new Error("An unfamiliar site-api Worker already exists. Check it before deploying.");
  }
  // Wrangler preserves existing secrets that aren't in the upload.
} else {
  secrets.HASH_SALT = randomBytes(32).toString("hex");
}

const dir = await mkdtemp(join(tmpdir(), "site-api-"));
try {
  const file = join(dir, "secrets.json");
  await writeFile(file, JSON.stringify(secrets), { mode: 0o600 });
  execFileSync("wrangler", ["deploy", "--secrets-file", file], {
    cwd: new URL("../workers/site-api/", import.meta.url),
    stdio: "inherit"
  });
} finally {
  await rm(dir, { recursive: true, force: true });
}

const url = `https://site-api.${subdomain}.workers.dev`;
for (let attempt = 0; attempt < 12; attempt++) {
  const response = await fetch(url + "/health", { signal: AbortSignal.timeout(5000), redirect: "error" }).catch(() => null);
  const result = response?.ok ? await response.json().catch(() => null) : null;
  if (result?.service === "site-api" && result.ready === true) {
    const message = `Worker ready. To enable visitor analytics, set the SITE_API repository variable to ${url} and run Deploy GitHub Pages on master.\n`;
    if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, message);
    console.log(message);
    break;
  }
  if (attempt === 11) throw new Error("Worker uploaded but health check failed. Keep SITE_API unset.");
  await new Promise((resolve) => setTimeout(resolve, 5000));
}
