import { readingTools, type NotesMode } from "./reading-tools";

// Measure the whole box so the equation number and padding count as well.
// KaTeX glyph widths round independently, so a single proportional resize
// can still clip the last symbol. Search to within 0.01em of the best fit.
function fitEquation(box: HTMLElement): void {
  const math = box.querySelector<HTMLElement>(".katex-display > .katex");
  if (!math) return;
  box.classList.remove("rd-wrap-math");
  math.style.removeProperty("--rd-math-size");
  if (box.scrollWidth <= box.clientWidth) return;

  let low = 0.75; // relative to the reader's Chinese body text size
  let high = parseFloat(getComputedStyle(math).fontSize) / parseFloat(getComputedStyle(box).fontSize);
  math.style.setProperty("--rd-math-size", low + "em");
  if (box.scrollWidth > box.clientWidth) {
    // Only break between KaTeX groups. A single unbreakable group (e.g.
    // an aligned matrix) must still scroll, with the number at its end.
    if (!math.querySelector(".katex-html > .base + .base")) return;
    box.classList.add("rd-wrap-math");
    if (box.scrollWidth > box.clientWidth) {
      box.classList.remove("rd-wrap-math");
      return;
    }
    high = 1;
    math.style.setProperty("--rd-math-size", "1em");
    if (box.scrollWidth <= box.clientWidth) return;
  }
  while (high - low > 0.01) {
    const size = (low + high) / 2;
    math.style.setProperty("--rd-math-size", size + "em");
    if (box.scrollWidth > box.clientWidth) high = size;
    else low = size;
  }
  math.style.setProperty("--rd-math-size", low + "em");
}

// A zoomed SVG shares the document with the original. Give its labels,
// arrowheads and other fragment references their own local identifiers.
function copySvg(original: SVGSVGElement) {
  const copy = original.cloneNode(true) as SVGSVGElement;
  const ids = new Map<string, string>();
  for (const el of [copy, ...copy.querySelectorAll("[id]")]) {
    if (!el.id) continue;
    const id = "rd-zoom-" + el.id;
    ids.set(el.id, id);
    el.id = id;
  }
  for (const el of [copy, ...copy.querySelectorAll("*")]) {
    for (const attr of el.attributes) {
      if (attr.name === "aria-labelledby" || attr.name === "aria-describedby") {
        attr.value = attr.value.split(/\s+/).map((part) => ids.get(part) ?? part).join(" ");
      } else if (attr.localName === "href" && attr.value.startsWith("#")) {
        const id = ids.get(attr.value.slice(1));
        if (id) attr.value = "#" + id;
      } else if (attr.value.includes("url(")) {
        attr.value = attr.value.replace(/url\(#([^)]+)\)/g, (value, id) => ids.has(id) ? `url(#${ids.get(id)})` : value);
      }
    }
  }
  return copy;
}

/*
 * Paper-reading page enhancements (ported from the reading template's
 * app.js). Everything here is optional: without JS the page is complete,
 * the section nav is a plain row of anchors and figures are not zoomable.
 *
 * - sticky section nav: scrollspy, centring, arrows/masks, wheel and drag
 * - right (notes) column: overflow state and fade hint
 * - figure zoom: a button per figure opens a native modal <dialog>
 * - narrow screens: each paragraph's notes folded behind a button
 */
export function initReading(): void {
  const root = document.querySelector<HTMLElement>(".rd");
  const nav = document.querySelector<HTMLElement>(".rd-toc");
  const track = nav?.querySelector<HTMLElement>(".rd-toc-track");
  if (!root || !nav || !track) return;

  const doc = document.documentElement;
  const narrow = window.matchMedia("(max-width: 880px)");
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
  const behavior = (): ScrollBehavior => (reduce.matches ? "auto" : "smooth");
  let navH = 48;

  const key = root.querySelector<HTMLButtonElement>(".rd-key button");
  if (key) {
    key.hidden = false;
    const closeKey = () => { key.ariaExpanded = "false"; };
    key.addEventListener("click", () => { key.ariaExpanded = String(key.ariaExpanded !== "true"); });
    key.addEventListener("blur", closeKey);
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") closeKey();
    });
    document.addEventListener("pointerdown", (event) => {
      if (key.ariaExpanded === "true" && event.target instanceof Node && !key.contains(event.target)) closeKey();
    });
  }

  /* ---------- sticky offset follows the real nav height ---------- */
  function setNavH(): void {
    navH = Math.round(nav!.getBoundingClientRect().height);
    doc.style.setProperty("--navh", `${navH}px`);
  }

  function updateStuck(): void {
    nav!.classList.toggle("is-stuck", nav!.getBoundingClientRect().top <= 1);
  }

  /* ---------- right column: overflow state and fade hint ---------- */
  // Rows use content-visibility: auto (reading.css), so off-screen rows are
  // never laid out. Reading scrollHeight on one would force its layout, so
  // only rows on screen are measured; a row is measured when it scrolls in.
  const rows = Array.from(root.querySelectorAll<HTMLElement>(".row"));
  const notes = new Map<HTMLElement, HTMLElement>();
  for (const row of rows) {
    const r = row.querySelector<HTMLElement>(":scope > .R");
    if (r) notes.set(row, r);
  }
  const visible = new Set<HTMLElement>();

  function rCheck(r: HTMLElement): void {
    if (narrow.matches || root!.classList.contains("rd-notes-folding")) {
      r.classList.remove("ovf", "atend");
      r.removeAttribute("tabindex");
      return;
    }
    const ovf = r.scrollHeight > r.clientHeight + 2;
    r.classList.toggle("ovf", ovf);
    if (ovf) r.tabIndex = 0;
    else r.removeAttribute("tabindex");
    r.classList.toggle("atend", !ovf || r.scrollTop + r.clientHeight >= r.scrollHeight - 4);
  }

  const hints = new Map<HTMLElement, HTMLElement>();

  function checkOverflow(box: HTMLElement): void {
    if (!box.clientWidth) return;
    const equation = box.matches(".eqbox");
    if (equation) fitEquation(box);
    const hint = hints.get(box);
    if (box.scrollWidth <= box.clientWidth) {
      if (hint) hint.hidden = true;
      box.removeAttribute("tabindex");
      box.removeAttribute("role");
      box.removeAttribute("aria-label");
      return;
    }

    const figure = box.matches(".svgwrap");
    const kind = equation ? "公式" : figure ? "图解" : "表格";
    box.tabIndex = 0;
    box.setAttribute("role", "group");
    box.setAttribute("aria-label", "可横向滚动的" + kind);
    const label = hint ?? document.createElement("div");
    const update = () => label.classList.toggle("atend", box.scrollLeft + box.clientWidth >= box.scrollWidth - 0.5);
    if (!hint) {
      label.className = "rd-scroll-hint no-print";
      label.setAttribute("aria-hidden", "true");
      label.textContent = figure && box.querySelector(".zoom")
        ? "左右滑动查看 · 点图放大" : "左右滑动查看";
      box.before(label);
      hints.set(box, label);
      box.addEventListener("scroll", update, { passive: true });
    }
    label.hidden = false;
    update();
  }

  function rowCheck(row: HTMLElement): void {
    for (const box of row.querySelectorAll<HTMLElement>(".eqbox, .tblwrap, .svgwrap")) checkOverflow(box);
    const r = notes.get(row);
    if (r) rCheck(r);
  }

  function visibleR(): void {
    for (const row of visible) rowCheck(row);
  }

  for (const r of notes.values()) {
    r.addEventListener("scroll", () => rCheck(r), { passive: true });
  }

  const io = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      const row = entry.target as HTMLElement;
      if (entry.isIntersecting) {
        visible.add(row);
        rowCheck(row);
      } else visible.delete(row);
    }
  });
  for (const row of rows) io.observe(row);
  for (const part of root.querySelectorAll<HTMLElement>(".board .dg, .board .ov, .sec-head[id]")) io.observe(part);

  /* ---------- nav: active section, sliding indicator, centring, arrows, masks, wheel, drag ---------- */
  const links = Array.from(track.querySelectorAll<HTMLAnchorElement>("a"));
  const targets = links.map((a) => document.getElementById(decodeURIComponent(a.hash.slice(1))));
  let current = -1;

  const indicator = document.createElement("span");
  indicator.className = "rd-toc-indicator";
  indicator.setAttribute("aria-hidden", "true");
  indicator.hidden = true;
  track.append(indicator);

  function updateIndicator(instant = false): void {
    const active = links[current];
    indicator.classList.toggle("slide", !instant && !indicator.hidden);
    indicator.hidden = !active?.offsetWidth;
    if (!indicator.hidden) {
      const width = Math.max(12, active.offsetWidth - 16);
      indicator.style.transform = `translateX(${active.offsetLeft + 8}px) scaleX(${width})`;
    }
  }

  function center(a: HTMLElement, smooth: boolean): void {
    const left = track!.scrollLeft + a.getBoundingClientRect().left - track!.getBoundingClientRect().left -
      (track!.clientWidth - a.offsetWidth) / 2;
    track!.scrollTo({ left: Math.max(0, left), behavior: smooth ? behavior() : "auto" });
  }

  track.addEventListener("focusin", (event) => {
    if (event.target instanceof HTMLAnchorElement && event.target.matches(":focus-visible")) center(event.target, false);
  });

  function spy(): void {
    const y = navH + 40;
    let idx = -1;
    targets.forEach((target, i) => {
      if (target && target.getBoundingClientRect().top <= y) idx = i;
    });
    if (idx === current) return;
    tools.select(idx);
    if (current >= 0) {
      links[current].classList.remove("active");
      links[current].removeAttribute("aria-current");
    }
    if (idx >= 0) {
      links[idx].classList.add("active");
      links[idx].setAttribute("aria-current", "location");
      center(links[idx], true);
    }
    current = idx;
    updateIndicator();
  }

  function edges(): void {
    const max = track!.scrollWidth - track!.clientWidth;
    nav!.classList.toggle("can-l", track!.scrollLeft > 2);
    nav!.classList.toggle("can-r", track!.scrollLeft < max - 2);
  }

  track.addEventListener("scroll", edges, { passive: true });
  nav.querySelector(".rd-toc-btn.l")?.addEventListener("click", () => {
    track.scrollBy({ left: -0.6 * track.clientWidth, behavior: behavior() });
  });
  nav.querySelector(".rd-toc-btn.r")?.addEventListener("click", () => {
    track.scrollBy({ left: 0.6 * track.clientWidth, behavior: behavior() });
  });
  track.addEventListener(
    "wheel",
    (event) => {
      if (event.ctrlKey || event.metaKey || Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
      const max = track.scrollWidth - track.clientWidth;
      if (max <= 0) return;
      if ((event.deltaY < 0 && track.scrollLeft <= 0) || (event.deltaY > 0 && track.scrollLeft >= max - 1)) return;
      event.preventDefault();
      track.scrollLeft += event.deltaY;
    },
    { passive: false }
  );

  let drag: { x: number; left: number; moved: boolean; id: number } | null = null;
  let suppress = false;
  track.addEventListener("pointerdown", (event) => {
    if (event.pointerType !== "mouse" || event.button !== 0) return;
    drag = { x: event.clientX, left: track.scrollLeft, moved: false, id: event.pointerId };
  });
  track.addEventListener("pointermove", (event) => {
    if (!drag) return;
    const dx = event.clientX - drag.x;
    if (!drag.moved && Math.abs(dx) > 5) {
      drag.moved = true;
      track.classList.add("dragging");
      try {
        track.setPointerCapture(drag.id);
      } catch {
        /* pointer already released */
      }
    }
    if (drag.moved) track.scrollLeft = drag.left - dx;
  });
  const endDrag = (): void => {
    if (!drag) return;
    if (drag.moved) {
      suppress = true;
      setTimeout(() => {
        suppress = false;
      }, 0);
    }
    track.classList.remove("dragging");
    drag = null;
  };
  track.addEventListener("pointerup", endDrag);
  track.addEventListener("pointercancel", endDrag);
  track.addEventListener(
    "click",
    (event) => {
      if (!suppress) return;
      event.preventDefault();
      event.stopPropagation();
      suppress = false;
    },
    true
  );
  track.addEventListener("dragstart", (event) => event.preventDefault());

  /* ---------- figure zoom: a button per figure, native modal dialog ---------- */
  // showModal() makes the page behind inert (Tab stays in the dialog), Esc
  // closes it natively, and focus goes back to the figure's button. The
  // dialog is an opaque bar (tip and close button) above a separate scroll
  // area, so the controls never cover the figure. Arrow, Page and Home/End
  // keys pan the figure whether the close button or the scroll area has
  // focus. The figures keep their own image semantics; the button next to
  // each one is the control (mouse users can also click the figure itself).
  const lb = document.createElement("dialog");
  lb.className = "rd-lb";
  lb.setAttribute("aria-label", "放大的图");
  lb.innerHTML =
    '<div class="rd-lb-bar">' +
    '<p class="rd-lb-tip" aria-hidden="true">方向键平移 · Esc 关闭</p>' +
    '<div class="rd-lb-tools">' +
    '<button type="button" data-zoom="out" aria-label="缩小">−</button>' +
    '<button type="button" data-zoom="fit" aria-pressed="false">适应窗口</button>' +
    '<button type="button" data-zoom="in" aria-label="放大">+</button>' +
    "</div>" +
    '<button class="rd-lb-close" type="button" autofocus aria-label="关闭放大的图">' +
    '<svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M5 5l10 10M15 5 5 15"/></svg>' +
    "</button>" +
    "</div>" +
    '<div class="rd-lb-scroll" role="group" aria-label="放大的图，方向键可平移"><div class="rd-lb-in"></div></div>' +
    '<div class="rd-lb-ring" aria-hidden="true"></div>';
  root.appendChild(lb);
  const lbScroll = lb.querySelector<HTMLElement>(".rd-lb-scroll")!;
  const lbIn = lb.querySelector<HTMLElement>(".rd-lb-in")!;
  const fitBtn = lb.querySelector<HTMLButtonElement>('[data-zoom="fit"]')!;
  let opener: HTMLButtonElement | null = null;
  let initialWidth = 0;
  let aspect = 1;
  let fitted = false;
  // Page scroll position while the dialog locks the page (classic scrollbars).
  let lockedY: number | null = null;
  let clearLbTimer: number | undefined;

  const clearLb = (): void => {
    clearTimeout(clearLbTimer);
    if (!lb.open) lbIn.replaceChildren();
  };

  // The scroll-area ring sits inside the area's own scrollbars (classic
  // scrollbars take room inside it); the name says "pan" only when it can.
  function fitScrollArea(): void {
    lb.style.setProperty("--rd-lb-sb-right", `${lbScroll.offsetWidth - lbScroll.clientWidth}px`);
    lb.style.setProperty("--rd-lb-sb-bottom", `${lbScroll.offsetHeight - lbScroll.clientHeight}px`);
    // A Tab stop (with its own focus ring) only when there is something to pan.
    const pans = lbScroll.scrollWidth > lbScroll.clientWidth || lbScroll.scrollHeight > lbScroll.clientHeight;
    if (pans) lbScroll.tabIndex = 0;
    else lbScroll.removeAttribute("tabindex");
    lbScroll.setAttribute("aria-label", pans ? "放大的图，方向键可平移" : "放大的图");
  }

  function zoom(mode: string): void {
    const figure = lbIn.firstElementChild as HTMLImageElement | SVGSVGElement | null;
    if (!figure) return;
    const before = figure.getBoundingClientRect();
    const canvas = lbScroll.getBoundingClientRect();
    const centerX = canvas.left + lbScroll.clientWidth / 2;
    const centerY = canvas.top + lbScroll.clientHeight / 2;
    const fit = Math.max(1, Math.min(initialWidth, lbScroll.clientWidth - 57, (lbScroll.clientHeight - 57) / aspect));
    const scaled = before.width * (mode === "in" ? 1.35 : 1 / 1.35);
    const width = mode === "fit" ? fit : Math.min(initialWidth * 4, Math.max(fit, scaled));
    fitted = mode === "fit";
    fitBtn.setAttribute("aria-pressed", String(fitted));
    figure.style.width = `${width}px`;
    figure.style.height = `${width * aspect}px`;
    const after = figure.getBoundingClientRect();
    // Keep the same detail at the centre of the viewport across zoom steps.
    lbScroll.scrollBy(
      after.left + (centerX - before.left) * after.width / before.width - centerX,
      after.top + (centerY - before.top) * after.height / before.height - centerY
    );
    fitScrollArea();
  }

  function openLb(el: HTMLImageElement | SVGSVGElement, button: HTMLButtonElement): void {
    if (lb.open) return;
    clearTimeout(clearLbTimer);
    const shown = el.getBoundingClientRect();
    let figure: HTMLImageElement | SVGSVGElement;
    let ratio: number;
    if (el instanceof HTMLImageElement) {
      const img = new Image();
      img.src = el.currentSrc || el.src;
      img.alt = el.alt;
      figure = img;
      ratio = (el.naturalHeight || shown.height) / (el.naturalWidth || shown.width);
    } else {
      const svg = copySvg(el);
      svg.style.minWidth = "0";
      svg.style.maxWidth = "none";
      svg.removeAttribute("class");
      figure = svg;
      const vb = el.viewBox?.baseVal;
      ratio = vb && vb.width ? vb.height / vb.width : shown.height / shown.width;
    }
    lbIn.replaceChildren(figure);
    opener = button;
    // Classic scrollbars (Windows, desktop Linux): the page's own scrollbar
    // stays usable beside a modal dialog. Lock the page while the dialog is
    // open; the padding keeps the text where it was. Overlay scrollbars
    // measure 0: no lock. Before showModal(), so `room` below sees the
    // final width.
    const sbw = window.innerWidth - doc.clientWidth;
    if (sbw > 0) {
      // Locking can make the browser re-anchor the scroll position (seen at
      // 900px: 29px); put the reader back exactly where they were on close.
      lockedY = window.scrollY;
      doc.style.setProperty("--rd-sbw", `${sbw}px`);
      doc.classList.add("rd-lb-lock");
    }
    lb.showModal();
    // Width the scroll area offers once open: its client width (classic
    // scrollbars excluded) less the canvas padding, with 1px of slack so a
    // sub-pixel width never leaves a figure that "fits" pannable.
    const room = lbScroll.clientWidth - 57;
    let w: number;
    if (el instanceof HTMLImageElement) {
      // Larger than on the page, at most the file's own size: fit the
      // window on a desktop (no sideways panning to read it), about twice
      // the page size on a phone.
      const nw = el.naturalWidth || shown.width;
      const cap = narrow.matches ? Math.max(room, shown.width * 2) : room;
      w = Math.max(shown.width, Math.min(nw, cap));
    } else {
      w = Math.max(shown.width, Math.min(room, window.innerWidth * 0.94, shown.width * 2.2));
      // On a narrow screen that cap keeps the figure at its page size (often
      // already wider than the window), so its text stays small: start at
      // least at the viewBox width, where the text has its nominal size,
      // and let the canvas pan.
      const vb = el.viewBox?.baseVal;
      if (narrow.matches && vb?.width) w = Math.max(w, vb.width);
      // A phone-specific drawing can already be as wide as its viewBox.
      if (el.closest(".svgwrap.narrow")) w = Math.max(w, shown.width * 1.5);
      figure.setAttribute("width", String(w));
      figure.setAttribute("height", String(w * ratio));
    }
    figure.style.width = `${w}px`;
    figure.style.height = `${w * ratio}px`;
    initialWidth = w;
    aspect = ratio;
    fitted = false;
    fitBtn.setAttribute("aria-pressed", "false");
    lbScroll.scrollTo(0, 0);
    fitScrollArea();
  }

  window.addEventListener("resize", () => {
    if (lb.open) fitted ? zoom("fit") : fitScrollArea();
  });

  lb.addEventListener("close", () => {
    if (lockedY !== null) {
      doc.classList.remove("rd-lb-lock");
      window.scrollTo({ top: lockedY, behavior: "instant" });
      lockedY = null;
    }
    if (reduce.matches || !CSS.supports("transition-behavior", "allow-discrete")) {
      lbIn.replaceChildren();
    } else {
      clearTimeout(clearLbTimer);
      clearLbTimer = window.setTimeout(clearLb, 220);
    }
    opener?.focus({ preventScroll: true });
    opener = null;
  });
  lb.addEventListener("transitionend", (event) => {
    if (event.target === lb && !lb.open) clearLb();
  });
  lb.addEventListener("click", (event) => {
    if (!(event.target instanceof Element)) return;
    const action = event.target.closest<HTMLButtonElement>("[data-zoom]")?.dataset.zoom;
    if (action) zoom(action);
    else if (event.target.closest(".rd-lb-close") || event.target === lbIn || event.target === lbScroll) lb.close();
  });
  // Keys that scroll: the scroll area handles them itself when it has focus;
  // from the close button they are passed on to it (the page behind must not
  // move).
  lb.addEventListener("keydown", (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (["+", "=", "-", "0"].includes(event.key)) {
      event.preventDefault();
      zoom(event.key === "0" ? "fit" : event.key === "-" ? "out" : "in");
      return;
    }
    if (event.target === lbScroll) return;
    const line = 40;
    const page = lbScroll.clientHeight * 0.875;
    const delta: Record<string, [number, number]> = {
      ArrowLeft: [-line, 0],
      ArrowRight: [line, 0],
      ArrowUp: [0, -line],
      ArrowDown: [0, line],
      PageUp: [0, -page],
      PageDown: [0, page],
      Home: [0, -lbScroll.scrollHeight],
      End: [0, lbScroll.scrollHeight]
    };
    const step = delta[event.key];
    if (!step) return;
    event.preventDefault();
    lbScroll.scrollBy(step[0], step[1]);
  });

  const zoomIcon =
    '<svg aria-hidden="true" viewBox="0 0 20 20" width="18" height="18"><circle cx="8.5" cy="8.5" r="5.25"/><path d="M12.4 12.4 17 17M8.5 6.2v4.6M6.2 8.5h4.6"/></svg>';
  for (const el of root.querySelectorAll<HTMLImageElement | SVGSVGElement>(
    "img.zoom, svg.zoom, .svgwrap:is(.wide, .narrow) > svg"
  )) {
    el.classList.add("zoom");
    const box = el.closest<HTMLElement>(".svgwrap") ?? el;
    const wrap = document.createElement("div");
    wrap.className = "rd-zoomable";
    box.replaceWith(wrap);
    wrap.append(box);
    const button = document.createElement("button");
    button.type = "button";
    button.className = "rd-zoom-btn";
    button.setAttribute("aria-haspopup", "dialog");
    button.setAttribute("aria-label", "放大这张图");
    button.innerHTML = zoomIcon + "放大";
    wrap.prepend(button);
    button.addEventListener("click", () => openLb(el, button));
    el.addEventListener("click", () => openLb(el, button));
  }

  /* ---------- narrow screens: notes folded per paragraph ---------- */
  // On a phone the notes column falls under each paragraph (three cards,
  // often taller than the paragraph itself). With JS, each paragraph's
  // notes fold behind a button naming the cards; the header switch opens them all
  // and is remembered. Folded notes use hidden="until-found", so find in
  // page still reaches them (and opens them). Desktop defaults to side notes.
  type Fold = { body: HTMLElement; button: HTMLButtonElement; expanded?: boolean };
  const folds = new Map<HTMLElement, Fold>();
  let notesMode: NotesMode = "fold";

  function setFold(fold: Fold, open: boolean): void {
    fold.button.setAttribute("aria-expanded", String(open));
    if (open) fold.body.removeAttribute("hidden");
    else fold.body.setAttribute("hidden", "until-found");
  }

  function applyNotes(mode = notesMode, reset = false): void {
    notesMode = mode;
    const folding = (narrow.matches || mode === "fold") && mode !== "off";
    root!.classList.toggle("rd-notes-folding", folding);
    for (const fold of folds.values()) {
      if (reset) fold.expanded = undefined;
      setFold(fold, !folding || (fold.expanded ?? mode === "all"));
    }
  }

  for (const [row, r] of notes) {
    const body = r.querySelector<HTMLElement>(":scope > .R-body");
    const count = body?.querySelectorAll(".card").length ?? 0;
    if (!body || count === 0) continue;
    const marker = row.querySelector(".pmark")?.textContent || r.querySelector(".R-title")?.textContent || "";
    r.setAttribute("aria-label", marker + " 批注");
    body.id ||= "rd-notes-" + (folds.size + 1);
    const button = document.createElement("button");
    button.type = "button";
    button.className = "R-toggle";
    button.setAttribute("aria-controls", body.id);
    const titles = Array.from(body.querySelectorAll(".card > h4"), (h) => h.textContent.trim()).filter(Boolean);
    const label = titles.length ? "批注：" + [...new Set(titles)].join(" · ") : "批注（" + count + "）";
    button.setAttribute("aria-label", label + " " + marker);
    button.innerHTML = '<span></span><svg aria-hidden="true" viewBox="0 0 12 12" width="12" height="12"><path d="M3 4.5 6 7.5 9 4.5"/></svg>';
    button.firstElementChild!.textContent = label;
    r.prepend(button);
    const fold: Fold = { body, button };
    folds.set(row, fold);
    button.addEventListener("click", () => expand(row, button.getAttribute("aria-expanded") !== "true"));
    body.addEventListener("beforematch", () => expand(row, true));
  }

  function expand(row: HTMLElement, open: boolean) {
    const fold = folds.get(row);
    if (!fold || notesMode === "off" || fold.button.getAttribute("aria-expanded") === String(open)) return;
    fold.expanded = open;
    setFold(fold, open);
    requestAnimationFrame(() => rowCheck(row));
  }

  const tools = readingTools(
    root,
    nav,
    links,
    visible,
    applyNotes,
    (target) => expand(target.closest<HTMLElement>(".row") ?? target, true),
    relayout
  );

  // Opening a details block changes only its own row.
  for (const details of root.querySelectorAll("details")) {
    const row = details.closest<HTMLElement>(".row");
    if (!row) continue;
    details.addEventListener("toggle", () => requestAnimationFrame(() => rowCheck(row)));
  }

  /* ---------- wiring ---------- */
  let ticking = false;
  function onScroll(): void {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      ticking = false;
      updateStuck();
      spy();
      tools.align();
    });
  }

  function relayout(): void {
    setNavH();
    updateStuck();
    visibleR();
    edges();
    spy();
    updateIndicator(true);
  }

  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", relayout);
  // Dark plates change the space inside a figure. KaTeX fonts can also
  // arrive after the first scroll to a previously skipped paragraph.
  new MutationObserver(visibleR).observe(doc, { attributes: true, attributeFilter: ["data-theme"] });
  document.fonts?.addEventListener("loadingdone", visibleR);
  new ResizeObserver(relayout).observe(nav);
  narrow.addEventListener("change", () => {
    applyNotes();
    relayout();
  });
  relayout();
  document.fonts?.ready.then(() => {
    relayout();
    if (current >= 0) center(links[current], false);
  });
  window.addEventListener("load", relayout);
}
