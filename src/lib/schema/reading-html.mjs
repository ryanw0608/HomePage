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
 * The rules accept only the shape the importer writes (hast-util-to-html
 * output after the importer's own clean-up), and report anything else
 * rather than trying to interpret it:
 *
 * - no comments, CDATA, doctype or processing instructions;
 * - attribute values in double quotes, with no raw "<" or ">", no
 *   backslash, and only the character references &amp; &lt; &gt; &quot;
 *   &apos; and numeric ones;
 * - tags and attributes are split on HTML whitespace only (tab, LF, FF,
 *   CR, space), as a browser does: U+00A0 and other Unicode spaces are
 *   part of a name or value, not separators;
 * - elements from READING_ELEMENTS only; end tags plain </name>; no on*
 *   attributes, and none of the attributes that load, submit, run or
 *   shadow something (FORBIDDEN_ATTRIBUTES, which includes name);
 * - links: #anchors, http(s): or mailto: on <a>, #anchors elsewhere;
 * - images: src is exactly img/<12 hex>.<png|jpg|webp|gif>;
 * - url() only to a local #id; no CSS function that loads an image
 *   (image-set() and the like) in any attribute but the prose ones (alt,
 *   title, aria-label, …); inline styles use no function but var(),
 *   calc() and url(#id).
 *
 * To allow a new element, check that it cannot run script, load a resource
 * or submit anything, then add it to READING_ELEMENTS with a note. To allow
 * a new attribute shape, make sure the scan in readingHtmlProblems still
 * sees every tag a browser would see.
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
  "codebase", "manifest", "xml:base", "xlink:arcrole", "xlink:role",
  // Attribution Reporting: Chrome sends a background request to this URL.
  "attributionsrc",
  // <img name="querySelector"> replaces document.querySelector for the page's own scripts.
  "name"
]);

const LINK_SCHEMES = /^(?:https?:|mailto:)/i;

// Attributes that only ever hold text for people (never a URL or a CSS
// value), so prose such as "image(s)", "element(s)" or TeX with backslashes
// is fine in them. Every other attribute is checked as if it could be CSS.
const PROSE_ATTRIBUTES = new Set([
  "alt", "title", "aria-label", "aria-description", "aria-roledescription", "aria-valuetext", "aria-placeholder"
]);

// The importer writes images as img/<first 12 hex of their sha256>.<ext>.
const IMAGE_SRC = /^img\/[0-9a-f]{12}\.(?:png|jpg|webp|gif)$/;

// CSS functions that fetch an image without url(). SVG presentation
// attributes (mask, cursor, …) are CSS values too, so no attribute may use
// them.
const LOADING_FUNCTIONS = new Set([
  "image-set", "-webkit-image-set", "image", "cross-fade", "-webkit-cross-fade", "element", "-moz-element", "src", "paint"
]);
// Inline styles: the generator uses var(); KaTeX can write calc() (wide
// accents, \widehat). url() is allowed here only because the url() rule
// below already limits it to a local #id.
const STYLE_FUNCTIONS = new Set(["var", "calc", "url"]);

// A numeric reference a browser would read as U+FFFD (zero, surrogate or
// beyond U+10FFFF) decodes to that here too instead of throwing.
const codePoint = (n) => (n > 0 && n <= 0x10ffff && (n < 0xd800 || n > 0xdfff) ? String.fromCodePoint(n) : "\ufffd");

/** Decode the character references hast-util-to-html may write. */
function decode(value) {
  return value
    .replace(/&#x([0-9a-f]+);?/gi, (_, hex) => codePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);?/g, (_, dec) => codePoint(Number(dec)))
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
  if (FORBIDDEN_ATTRIBUTES.has(name)) return "attribute that loads, submits, runs or shadows something";
  if (PROSE_ATTRIBUTES.has(name)) return null;
  // CSS escapes ("\\75rl(") and "\\\\host" URLs: the importer never writes a backslash.
  if (value.includes("\\")) return "backslash in an attribute value";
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
    // Exactly what the importer writes: img/<12 hex>.<ext>.
    return IMAGE_SRC.test(value) ? null : "image src that is not img/<12 hex>.<png|jpg|webp|gif> (the page must not load anything from elsewhere)";
  }
  // SVG paint servers and markers: url(#id) only. Checked on every "url(",
  // closed or not (an unclosed url( runs to the end of the value and still
  // counts in CSS).
  if (/url\((?!["']?#)/.test(v)) return "url() that is not a local #id";
  if (name === "style" && /expression\(|javascript:|@import|behavior:/.test(v)) return "unsafe inline style";
  // CSS function names, read from the value as written (no backslash can
  // reach here, so no escaped name either).
  const functions = Array.from(value.toLowerCase().matchAll(/([a-z0-9_-]+)\(/g), (m) => m[1]);
  const loader = functions.find((fn) => LOADING_FUNCTIONS.has(fn));
  if (loader) return `${loader}() can load an image`;
  if (name === "style") {
    const other = functions.find((fn) => !STYLE_FUNCTIONS.has(fn));
    if (other) return `${other}() in an inline style (only var(), calc() and url(#id) are allowed)`;
  }
  return null;
}

/**
 * Scan serialized reading HTML. This is a scan, not a parser: it can only
 * be trusted on markup shaped like the importer's output, so it reports
 * whatever could make a browser see a tag the scan does not (a comment,
 * CDATA or the text of an RCDATA <title> holding a "<" that the scan reads
 * as part of an attribute value, or a reference decode() does not know).
 * Within that shape the text has no raw "<" (hast-util-to-html escapes
 * it), so every "<" followed by a letter is a start tag to a browser too,
 * and each one has to parse as a plain start tag (`<svg/onload=…>` does
 * not, and is reported).
 * @param {string} html
 * @returns {string[]} problems found (empty when the page is clean)
 */
export function readingHtmlProblems(html) {
  const problems = [];
  // [\t\n\f\r ] rather than \s: JS \s also matches U+00A0, U+2028, U+3000
  // and others, which a browser keeps inside an unquoted value; splitting
  // on them would let the rest of a value pass as harmless attribute names.
  const tagRe = /<([a-zA-Z][^\t\n\f\r />]*)((?:[\t\n\f\r ]+[^\t\n\f\r "'>/=]+(?:[\t\n\f\r ]*=[\t\n\f\r ]*(?:"[^"]*"|'[^']*'|[^\t\n\f\r "'=<>`]+))?)*)[\t\n\f\r ]*\/?>/y;
  const attrRe = /([^\t\n\f\r "'>/=]+)(?:[\t\n\f\r ]*=[\t\n\f\r ]*(?:"([^"]*)"|'([^']*)'|([^\t\n\f\r "'=<>`]+)))?/g;
  const openRe = /<[a-zA-Z]/g;
  // The importer drops comments; CDATA, doctype and processing instructions
  // never reach it. Their content is not markup to a browser.
  if (/<[!?]/.test(html)) problems.push("comment, CDATA, doctype or processing instruction");
  // End tags are not scanned below, so they must be plain: an end tag with
  // attributes can hold a quote that swallows the markup after it.
  if (/<\/(?![a-zA-Z][a-zA-Z0-9-]*>)/.test(html)) problems.push("end tag that is not a plain </name>");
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
      const raw = attr[2] ?? attr[3] ?? attr[4] ?? "";
      // The importer always writes "…"; other quoting is where a scan and a
      // browser are most likely to read a value differently.
      if (attr[3] !== undefined || attr[4] !== undefined) problems.push(`<${tag} ${name}>: attribute value not in double quotes`);
      // A "<" or ">" in a value is how a tag hides from this scan; the
      // importer escapes both. A named reference other than the five below
      // would be decoded by a browser but not by decode().
      if (/[<>]/.test(raw)) problems.push(`<${tag} ${name}>: raw "<" or ">" in an attribute value`);
      // Named references are case-sensitive here (a browser also reads &AMP; and &QUOT;).
      if (/&(?!(?:amp|lt|gt|quot|apos|#\d+|#[xX][0-9a-fA-F]+);)/.test(raw)) problems.push(`<${tag} ${name}>: character reference the importer does not write`);
      const value = decode(raw);
      const reason = attributeProblem(tag, name, value);
      if (reason) problems.push(`<${tag} ${name}="${value.slice(0, 60)}">: ${reason}`);
    }
  }
  return problems;
}
