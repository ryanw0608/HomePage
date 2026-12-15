// Preserve a block ID instead of a pixel offset. The height of offscreen
// paragraphs is estimated until the browser lays them out.
export const positionKey = (path: string) => "yw-reading-position:" + path;

export function trackPosition(root: HTMLElement, nav: HTMLElement, revealNotes: (target: HTMLElement) => void) {
  const key = positionKey(location.pathname);
  const body = root.querySelector<HTMLElement>(".rd-body")!;
  const percent = nav.querySelector<HTMLElement>(".rd-percent")!;
  const bar = nav.querySelector<HTMLElement>(".rd-progress")!;
  const blocks = body.querySelectorAll<HTMLElement>(".row[id], .dg[id], .ov[id], .sec-head[id]");
  const visible = new Set<HTMLElement>();
  let last = "";
  let timer: number;
  percent.hidden = false;

  // Observe only the outer boxes. Measuring descendants of every paragraph
  // would force the entire paper to render on the first frame.
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      const block = entry.target as HTMLElement;
      if (entry.isIntersecting) visible.add(block);
      else visible.delete(block);
    }
  });
  for (const block of blocks) observer.observe(block);

  function currentBlock() {
    const line = nav.offsetHeight + 40;
    if (body.getBoundingClientRect().top > line) return;
    let current: HTMLElement | undefined;
    let top = Infinity;
    for (const block of visible) {
      const rect = block.getBoundingClientRect();
      if (rect.bottom > line && rect.top < top) {
        top = rect.top;
        current = block;
      }
    }
    return current;
  }

  function save() {
    const pending = currentBlock();
    if (!pending || pending.id === last) return;
    const heading = pending.closest(".sec")?.querySelector("h2")?.textContent;
    const marker = pending.querySelector(".pmark, .dg-h, .ov-h")?.textContent;
    const title = [heading, marker].filter(Boolean).join(" · ").slice(0, 52);
    last = pending.id;
    try {
      localStorage.setItem(key, JSON.stringify({ id: pending.id, title }));
    } catch { /* Storage is optional. */ }
  }

  // content-visibility estimates can change by several screens as the
  // destination comes into view. Follow one requested anchor through the
  // layout changes, giving control back immediately on user input.
  let pin: { block: HTMLElement; top: number } | undefined;
  let release: number;
  const cancel = () => {
    pin = undefined;
    document.documentElement.classList.remove("rd-aligning");
  };
  for (const event of ["wheel", "touchstart", "pointerdown", "keydown"]) {
    window.addEventListener(event, (e) => {
      if (e.target instanceof Element && e.target.closest("dialog")) return;
      cancel();
    }, { passive: true, capture: true });
  }
  function align() {
    if (!pin) return;
    const rect = pin.block.getBoundingClientRect();
    const offset = Math.max(pin.top, nav.offsetHeight + 32 - rect.height);
    const shift = rect.top - offset;
    if (Math.abs(shift) > 1) window.scrollBy({ top: shift, behavior: "instant" });
  }
  function hold(block: HTMLElement, top = nav.offsetHeight + 14) {
    pin = { block, top };
    document.documentElement.classList.add("rd-aligning");
    clearTimeout(release);
    release = window.setTimeout(cancel, 2200);
    requestAnimationFrame(align);
  }
  function follow(hash: string) {
    let id: string;
    try { id = decodeURIComponent(hash.slice(1)); } catch { return; }
    const target = document.getElementById(id);
    if (!target || !body.contains(target)) return;
    revealNotes(target);
    hold(target);
  }
  window.addEventListener("hashchange", () => follow(location.hash));
  // Following the same link again does not fire hashchange. The reader
  // may have folded the notes or scrolled away since the first jump.
  root.addEventListener("click", (event) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const a = event.target instanceof Element ? event.target.closest("a") : null;
    if (a?.hash && a.href === location.href && !a.target && !a.hasAttribute("download")) follow(a.hash);
  });
  const navigation = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
  if (location.hash && navigation?.type !== "back_forward") follow(location.hash);
  new ResizeObserver(() => {
    align();
    update();
  }).observe(body);

  function update(record = false) {
    if (record) align();
    const rect = body.getBoundingClientRect();
    const total = Math.max(1, rect.height - innerHeight + nav.offsetHeight);
    const ratio = Math.min(1, Math.max(0, (nav.offsetHeight - rect.top) / total));
    const value = Math.round(ratio * 100) + "%";
    if (percent.textContent !== value) percent.textContent = value;
    bar.style.transform = `scaleX(${ratio})`;
    if (!record || document.querySelector("dialog[open]")) return;
    clearTimeout(timer);
    timer = window.setTimeout(save, 450);
  }

  // An explicit resume link leaves incoming fragments and history restoration alone.
  window.addEventListener("pagehide", () => {
    clearTimeout(timer);
    save();
  });
  return { update, currentBlock, hold };
}
