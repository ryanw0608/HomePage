import { withBase } from "@/lib/paths";

type Metric = "active" | "summary" | "countries" | "pages" | "referrers";
type Row = { x: string; y: number };

const names = new Intl.DisplayNames(["en"], { type: "region" });
const count = new Intl.NumberFormat("en");
const limit = 10_000; // GROUP BY limit for daily hashes in workers/site-api/index.js

function country(code: string) {
  if (code === "XX") return "Unknown";
  if (code === "T1") return "Tor";
  return /^[A-Z]{2}$/.test(code) ? names.of(code) ?? code : code;
}

function pageLabel(path: string) {
  if (path === withBase()) return "Home";
  if (path === withBase("paper-reading/")) return "Reading notes";
  if (path === withBase("stats/")) return "Visitors";
  if (path === withBase("rss/")) return "RSS feed";
  const slug = path.split("/").filter(Boolean).pop();
  return slug?.replaceAll("-", " ").replace(/^./, (letter) => letter.toUpperCase()) || path;
}

function validCount(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function showNumber(element: HTMLElement, value: unknown, error: string) {
  const valid = validCount(value);
  element.classList.toggle("missing", !valid);
  element.textContent = valid ? count.format(value) : error;
  return valid;
}

function showList(list: HTMLOListElement, rows: Row[], label: (key: string) => string) {
  const max = rows[0]?.y || 1;
  const items = rows.map(({ x, y }) => {
    const item = document.createElement("li");
    item.style.setProperty("--bar", `${100 * y / max}%`);
    const name = document.createElement("span");
    name.textContent = label(x);
    name.title = x;
    const value = document.createElement("strong");
    value.textContent = count.format(y);
    item.append(name, value);
    return item;
  });
  list.replaceChildren(...items);
  if (!items.length) message(list, "No activity recorded.");
}

function message(list: HTMLOListElement, text: string) {
  const item = document.createElement("li");
  item.textContent = text;
  list.replaceChildren(item);
}

export function showStats(page: HTMLElement, api: string) {
  const regions = new Map(Array.from(page.querySelectorAll<SVGGraphicsElement>("[data-cc]"), (region) =>
    [region.dataset.cc!, region] as const
  ));
  const note = page.querySelector<HTMLElement>("[data-map-note]")!;
  const active = page.querySelector<HTMLElement>("[data-active]")!;
  const visitors = page.querySelector<HTMLElement>("[data-visitors]")!;
  const views = page.querySelector<HTMLElement>("[data-views]")!;
  const status = page.querySelector<HTMLElement>("[data-stats-error]")!;
  const failed = new Set<Metric>();
  const limited = new Set<Metric>();
  page.querySelectorAll("[data-live]").forEach((part) => part.removeAttribute("hidden"));

  function updateMap(rows: Row[]) {
    regions.forEach((region) => {
      delete region.dataset.level;
      region.querySelector("title")?.remove();
    });

    const max = rows[0]?.y || 1;
    let shown = 0;
    for (const { x, y } of rows) {
      const region = regions.get(x);
      if (!region || y === 0) continue;
      const ratio = y / max;
      region.dataset.level = ratio > 0.66 ? "3" : ratio > 0.25 ? "2" : "1";
      const title = document.createElementNS("http://www.w3.org/2000/svg", "title");
      title.textContent = `${country(x)} · ${count.format(y)} visitor-${y === 1 ? "day" : "days"}`;
      region.prepend(title);
      shown++;
    }
    if (rows.length === 0) note.textContent = "No visits with a location yet.";
    else if (shown === rows.length) note.textContent = `${shown} ${shown === 1 ? "location" : "locations"} mapped`;
    else note.textContent = `${shown} of ${rows.length} locations mapped · All listed below`;
  }

  function updateLimit(metric: Metric, groups: number) {
    if (groups >= limit) limited.add(metric);
    else limited.delete(metric);
    page.querySelector<HTMLElement>("[data-limit]")!.hidden = limited.size === 0;
  }

  // Each panel owns its request and retry. Clearing a failed panel prevents
  // stale counts (especially "active") from appearing current.
  function display(metric: Metric, data: unknown, error = "Unavailable") {
    if (metric === "active" || metric === "summary") {
      const result = data as { visitors?: unknown; pageviews?: unknown } | null;
      const people = result?.visitors;
      updateLimit(metric, validCount(people) ? people : 0);
      if (metric === "active") return showNumber(active, people, error);
      const hasVisitors = showNumber(visitors, people, error);
      const hasViews = showNumber(views, result?.pageviews, error);
      return hasVisitors && hasViews;
    }

    const list = page.querySelector<HTMLOListElement>(`[data-list="${metric}"]`)!;
    const ok = Array.isArray(data) && data.every((r) => typeof r?.x === "string" && validCount(r.y));
    const rows: Row[] = ok ? data : [];
    if (metric === "countries") {
      updateLimit(metric, rows.reduce((sum, row) => sum + row.y, 0));
      updateMap(rows);
      if (!ok) note.textContent = error;
    }
    if (ok) showList(list, rows, metric === "countries" ? country : metric === "pages" ? pageLabel : (x) => x);
    else message(list, error);
    return ok;
  }

  // Match the Worker's 60s / 300s cache. On a transient failure retry once
  // after its short error cache expires, then resume normal polling.
  function poll(metric: Metric) {
    const interval = metric === "active" ? 60_000 : 300_000;
    let next = 0;
    let timer: number;
    let retried = false;

    async function refresh() {
      clearTimeout(timer);
      if (document.hidden || next === Infinity) return;
      if (next > Date.now()) {
        timer = window.setTimeout(refresh, next - Date.now());
        return;
      }
      next = Infinity;
      let ok = false;
      let unconfigured = false;
      try {
        const res = await fetch(`${api}/stats/${metric}`, { signal: AbortSignal.timeout(12_000) });
        unconfigured = res.status === 503;
        const data = res.ok ? await res.json() : null;
        ok = display(metric, data, unconfigured ? "Not configured" : undefined);
      } catch {
        display(metric, null);
      }
      if (ok) failed.delete(metric);
      else failed.add(metric);
      status.hidden = failed.size === 0;
      retried = !ok && !unconfigured && !retried;
      const delay = retried ? 30_000 : interval;
      next = Date.now() + delay;
      if (!document.hidden) timer = window.setTimeout(refresh, delay);
    }

    document.addEventListener("visibilitychange", refresh);
    refresh();
  }

  (["active", "summary", "countries", "pages", "referrers"] as const).forEach(poll);
}
