// Keep explicit jumps and settings changes aligned as off-screen rows finish rendering.
export function createReadingAnchor(
  root: HTMLElement,
  nav: HTMLElement,
  visible: ReadonlySet<HTMLElement>,
  revealNotes: (target: HTMLElement) => void
) {
  const body = root.querySelector<HTMLElement>(".rd-body")!;

  function currentBlock(): HTMLElement | undefined {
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

  // content-visibility estimates can change by several screens as the
  // destination comes into view. Follow one requested anchor through the
  // layout changes, giving control back immediately on user input.
  let pin: { block: HTMLElement; top: number } | undefined;
  let release: number | undefined;
  const cancel = (): void => {
    pin = undefined;
    clearTimeout(release);
    document.documentElement.classList.remove("rd-aligning");
  };
  for (const event of ["wheel", "touchstart", "pointerdown", "keydown"]) {
    window.addEventListener(
      event,
      (e) => {
        if (!pin) return;
        if (e.target instanceof Element && e.target.closest("dialog")) return;
        cancel();
      },
      { passive: true, capture: true }
    );
  }

  function align(): void {
    if (!pin) return;
    const rect = pin.block.getBoundingClientRect();
    const offset = Math.max(pin.top, nav.offsetHeight + 32 - rect.height);
    const shift = rect.top - offset;
    if (Math.abs(shift) > 1) window.scrollBy({ top: shift, behavior: "instant" });
  }

  function hold(block: HTMLElement, top = nav.offsetHeight + 14): void {
    pin = { block, top };
    document.documentElement.classList.add("rd-aligning");
    clearTimeout(release);
    release = window.setTimeout(cancel, 2200);
    requestAnimationFrame(align);
  }

  function follow(hash: string): void {
    let id: string;
    try {
      id = decodeURIComponent(hash.slice(1));
    } catch {
      return;
    }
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

  new ResizeObserver(align).observe(body);

  return { currentBlock, hold, align };
}
