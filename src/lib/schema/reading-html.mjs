/*
 * What an imported paper reading (src/readings/<slug>/page.html) may
 * contain. The HTML comes from a generator fed with third-party paper text
 * and is injected with set:html, and the site has no CSP to fall back on,
 * so it is checked twice with the same rules:
 *
 * - scripts/import-reading.mjs: refuses to write a page that breaks them;
 * - src/lib/content.ts: fails the build if page.html (edited by hand or
 *   written some other way) breaks them.
 *
 * To allow a new element, check that it cannot run script, load a resource
 * or submit anything, then add it to READING_ELEMENTS with a note.
 */

/**
 * Elements the reading pages use: everything measured in the first import
 * (Attention Is All You Need, 2026-12, 59 elements) plus the MathML that
 * the site's KaTeX can emit without `trust` (read from katex.mjs:
 * mspace, mroot, mover, munder, munderover, mpadded, mphantom, menclose).
 * Lower case; SVG names compared case-insensitively.
 * @type {ReadonlySet<string>}
 */
export const READING_ELEMENTS = new Set([
  // text and structure
  "section", "div", "span", "p", "h2", "h3", "h4", "aside", "figure", "figcaption",
  "a", "b", "i", "sup", "sub", "br", "ul", "ol", "li", "details", "summary", "img",
  "table", "thead", "tbody", "tr", "th", "td",
  // inline SVG figures
  "svg", "g", "defs", "marker", "title", "desc", "rect", "circle", "line", "polyline", "polygon", "path", "text", "tspan",
  // MathML from KaTeX
  "math", "semantics", "annotation", "mrow", "mi", "mn", "mo", "mtext", "mspace", "mstyle",
  "mfrac", "msqrt", "mroot", "msub", "msup", "msubsup", "mover", "munder", "munderover",
  "mtable", "mtr", "mtd", "mpadded", "mphantom", "menclose"
]);

// Attributes that run script, load something or submit something. on* is
// checked by prefix.
const FORBIDDEN_ATTRIBUTES = new Set([
  "srcdoc", "formaction", "action", "srcset", "ping", "poster", "background", "data",
  "codebase", "manifest", "xml:base", "xlink:arcrole", "xlink:role"
]);

const LINK_SCHEMES = /^(?:https?:|mailto:)/i;

/** Decode the character references hast-util-to-html may write. */
function decode(value) {
  return value
    .replace(/&#x([0-9a-f]+);?/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);?/g, (_, dec) => String.fromCodePoint(Number(dec)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

// Browsers ignore ASCII whitespace and control characters inside a URL
// scheme ("java\tscript:"), so compare with those removed.
const squeeze = (value) => value.replace(/[\u0000- \u007f]+/g, "").toLowerCase();

/**
 * Check one attribute against the rules. Returns a reason, or null if fine.
 * @param {string} tag lower-case element name
 * @param {string} name lower-case attribute name
 * @param {string} value decoded attribute value
 * @returns {string | null}
 */
export function attributeProblem(tag, name, value) {
  if (name.startsWith("on")) return "event-handler attribute";
  if (FORBIDDEN_ATTRIBUTES.has(name)) return "attribute that loads, submits or runs something";
  const v = squeeze(value);
  if (name === "href" || name === "xlink:href") {
    if (v.startsWith("#")) return null;
    if (tag === "a" && LINK_SCHEMES.test(v)) return null;
    return tag === "a"
      ? "link that is not #anchor, http(s): or mailto:"
      : "non-anchor reference (only #id is allowed outside <a>)";
  }
  if (name === "src") {
    if (tag !== "img") return "src outside <img>";
    if (/^[a-z][a-z0-9+.-]*:/.test(v) || v.startsWith("//")) return "image that is not a local file (the page must not load anything from elsewhere)";
    return null;
  }
  if (/url\(/.test(v)) {
    // SVG paint servers and markers: url(#id) only.
    const urls = v.match(/url\(([^)]*)\)/g) ?? [];
    if (urls.some((u) => !/^url\((["']?)#[^"')]*\1\)$/.test(u))) return "url() that is not a local #id";
  }
  if (name === "style" && /expression\(|javascript:|@import|behavior:/.test(v)) return "unsafe inline style";
  return null;
}

/**
 * Scan serialized reading HTML. Text is escaped by hast-util-to-html, so a
 * literal "<" followed by a letter always opens a tag; each one must parse
 * as a plain start tag, otherwise it is reported (a hand edit such as
 * `<svg/onload=…>` cannot slip past the attribute check).
 * @param {string} html
 * @returns {string[]} problems found (empty when the page is clean)
 */
export function readingHtmlProblems(html) {
  const problems = [];
  const tagRe = /<([a-zA-Z][^\s/>]*)((?:\s+[^\s"'>/=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?)*)\s*\/?>/y;
  const attrRe = /([^\s"'>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  const openRe = /<[a-zA-Z]/g;
  for (let open = openRe.exec(html); open; open = openRe.exec(html)) {
    tagRe.lastIndex = open.index;
    const match = tagRe.exec(html);
    if (!match) {
      problems.push(`${html.slice(open.index, open.index + 60).replace(/\s+/g, " ")}…: tag that does not parse as a plain start tag`);
      continue;
    }
    openRe.lastIndex = tagRe.lastIndex; // attribute values are not scanned for tags
    const tag = match[1].toLowerCase();
    if (!READING_ELEMENTS.has(tag)) problems.push(`<${tag}>: element not in the allowlist`);
    for (const attr of (match[2] ?? "").matchAll(attrRe)) {
      const name = attr[1].toLowerCase();
      const value = decode(attr[2] ?? attr[3] ?? attr[4] ?? "");
      const reason = attributeProblem(tag, name, value);
      if (reason) problems.push(`<${tag} ${name}="${value.slice(0, 60)}">: ${reason}`);
    }
  }
  return problems;
}
