/*
 * Paper-reading page enhancements (ported from the reading template's
 * app.js). Everything here is optional: without JS the page is complete,
 * the section nav is a plain row of anchors and figures are not zoomable.
 *
 * - sticky section nav: scrollspy, centring, arrows/masks, wheel and drag
 * - right (notes) column: overflow state, fade hint, per-row progress
 * - figure lightbox, keyboard accessible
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

  /* ---------- sticky offset follows the real nav height ---------- */
  function setNavH(): void {
    navH = Math.round(nav!.getBoundingClientRect().height);
    doc.style.setProperty("--navh", `${navH}px`);
  }

  /* ---------- right column: overflow state, fade hint, progress ---------- */
  // Rows use content-visibility: auto (reading.css), so off-screen rows are
  // never laid out. Reading scrollHeight on one would force its layout, so
  // only rows on screen are measured; a row is measured when it scrolls in.
  const rows = Array.from(root.querySelectorAll<HTMLElement>(".row:not(.full)"));
  const notes = new Map<HTMLElement, HTMLElement>();
  for (const row of rows) {
    const r = row.querySelector<HTMLElement>(":scope > .R");
    if (r) notes.set(row, r);
  }
  const visible = new Set<HTMLElement>();

  function rCheck(r: HTMLElement): void {
    if (narrow.matches) {
      r.classList.remove("ovf", "atend");
      return;
    }
    const ovf = r.scrollHeight > r.clientHeight + 2;
    r.classList.toggle("ovf", ovf);
    r.classList.toggle("atend", !ovf || r.scrollTop + r.clientHeight >= r.scrollHeight - 4);
  }

  function rowCheck(row: HTMLElement): void {
    const r = notes.get(row);
    if (r) rCheck(r);
  }

  function visibleR(): void {
    for (const row of visible) rowCheck(row);
  }

  for (const r of notes.values()) {
    r.addEventListener("scroll", () => rCheck(r), { passive: true });
  }

  function progress(): void {
    if (narrow.matches) return;
    for (const row of visible) {
      const rc = row.getBoundingClientRect();
      const r = notes.get(row);
      const span = rc.height - (r ? r.offsetHeight : 0) - 10;
      let p = span > 40 ? (navH + 10 - rc.top) / span : rc.top <= navH + 10 ? 1 : 0;
      p = Math.max(0, Math.min(1, p));
      r?.querySelector<HTMLElement>(".R-prog")?.style.setProperty("--p", p.toFixed(4));
    }
  }

  const io = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      const row = entry.target as HTMLElement;
      if (entry.isIntersecting) {
        visible.add(row);
        rowCheck(row);
      } else visible.delete(row);
    }
    progress();
  });
  for (const row of rows) io.observe(row);

  /* ---------- nav: active section, centring, arrows, masks, wheel, drag ---------- */
  const links = Array.from(track.querySelectorAll<HTMLAnchorElement>("a"));
  const targets = links.map((a) => document.getElementById(decodeURIComponent(a.hash.slice(1))));
  let current = -1;

  function center(a: HTMLElement, smooth: boolean): void {
    const left = a.offsetLeft - (track!.clientWidth - a.offsetWidth) / 2;
    track!.scrollTo({ left: Math.max(0, left), behavior: smooth ? behavior() : "auto" });
  }

  function spy(): void {
    const y = navH + 40;
    let idx = -1;
    targets.forEach((target, i) => {
      if (target && target.getBoundingClientRect().top <= y) idx = i;
    });
    if (idx === current) return;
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
      if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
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

  /* ---------- lightbox (img + inline svg), keyboard accessible ---------- */
  const lb = document.createElement("div");
  lb.className = "rd-lb";
  lb.setAttribute("role", "dialog");
  lb.setAttribute("aria-modal", "true");
  lb.setAttribute("aria-label", "放大的图");
  lb.tabIndex = -1;
  lb.innerHTML = '<div class="rd-lb-in"></div><div class="rd-lb-tip">点击任意处或按 Esc 关闭</div>';
  root.appendChild(lb);
  const lbIn = lb.firstElementChild as HTMLElement;
  let opener: HTMLElement | SVGElement | null = null;

  function openLb(el: HTMLElement | SVGElement): void {
    lbIn.innerHTML = "";
    const shown = el.getBoundingClientRect();
    if (el instanceof HTMLImageElement) {
      const img = new Image();
      img.src = el.currentSrc || el.src;
      img.alt = el.alt;
      const nw = el.naturalWidth || shown.width;
      const nh = el.naturalHeight || shown.height;
      const w = Math.max(nw, shown.width);
      img.style.width = `${w}px`;
      img.style.height = `${(w * nh) / nw}px`;
      lbIn.appendChild(img);
    } else {
      const svg = el.cloneNode(true) as SVGSVGElement;
      const vb = (el as SVGSVGElement).viewBox?.baseVal;
      const ratio = vb && vb.width ? vb.height / vb.width : shown.height / shown.width;
      const w = Math.max(shown.width, Math.min(window.innerWidth * 0.94, shown.width * 2.2));
      svg.setAttribute("width", String(w));
      svg.setAttribute("height", String(w * ratio));
      svg.style.width = `${w}px`;
      svg.style.height = `${w * ratio}px`;
      svg.style.minWidth = "0";
      svg.removeAttribute("class");
      svg.removeAttribute("tabindex");
      svg.removeAttribute("role");
      lbIn.appendChild(svg);
    }
    opener = el;
    lb.classList.add("on");
    lb.scrollTop = 0;
    lb.scrollLeft = 0;
    lb.focus();
  }

  function closeLb(): void {
    if (!lb.classList.contains("on")) return;
    lb.classList.remove("on");
    lbIn.innerHTML = "";
    opener?.focus();
    opener = null;
  }

  lb.addEventListener("click", closeLb);
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeLb();
  });

  for (const el of root.querySelectorAll<HTMLElement | SVGElement>("img.zoom, svg.zoom")) {
    el.tabIndex = 0;
    if (el instanceof HTMLImageElement) el.setAttribute("role", "button");
    el.setAttribute("aria-haspopup", "dialog");
    el.addEventListener("click", (event) => {
      event.preventDefault();
      openLb(el);
    });
    el.addEventListener("keydown", (event) => {
      const key = (event as KeyboardEvent).key;
      if (key !== "Enter" && key !== " ") return;
      event.preventDefault();
      openLb(el);
    });
  }

  // Opening a details block changes only its own row.
  for (const details of root.querySelectorAll("details")) {
    const row = details.closest<HTMLElement>(".row");
    if (!row) continue;
    details.addEventListener("toggle", () =>
      setTimeout(() => {
        rowCheck(row);
        progress();
      }, 30)
    );
  }

  /* ---------- wiring ---------- */
  let ticking = false;
  function onScroll(): void {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      ticking = false;
      spy();
      progress();
    });
  }

  function relayout(): void {
    setNavH();
    visibleR();
    edges();
    spy();
    progress();
  }

  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", relayout);
  new ResizeObserver(setNavH).observe(nav);
  narrow.addEventListener("change", relayout);
  relayout();
  document.fonts?.ready.then(() => {
    relayout();
    if (current >= 0) center(links[current], false);
  });
  window.addEventListener("load", relayout);
}
