import { createReadingAnchor } from "./reading-anchor";

export type NotesMode = "fold" | "all" | "off";

function jump(target: HTMLElement, number: string, title: string | Node) {
  const link = document.createElement("a");
  link.href = "#" + encodeURIComponent(target.id);
  const n = document.createElement("span");
  n.textContent = number;
  link.append(n, title);
  return link;
}

// Keep visible text, dropping duplicate MathML, badges and numbering.
function plainTitle(heading: Element | null) {
  if (!heading) return "";
  const copy = heading.cloneNode(true) as Element;
  copy.querySelectorAll(".katex-mathml, .tag, .aux-no, .rn, .cid").forEach((el) => el.remove());
  return copy.textContent?.trim() ?? "";
}

// Preserve typeset formulas (a square root can be drawn with SVG, so
// textContent alone could change the meaning). Don't nest links or IDs.
function excerpt(source: Element) {
  const copy = document.createElement("span");
  for (const node of source.childNodes) copy.append(node.cloneNode(true));
  copy.querySelectorAll(".aux-no, .rn, .cid, .tag").forEach((node) => node.remove());
  copy.querySelectorAll("[id]").forEach((node) => node.removeAttribute("id"));
  copy.querySelectorAll("a").forEach((a) => a.replaceWith(...a.childNodes));
  if (copy.firstChild?.nodeType === Node.TEXT_NODE) {
    copy.firstChild.textContent = copy.firstChild.textContent?.replace(/^(?:图|表)\s*\d+[.：:、\s]*/, "") ?? "";
  }
  return copy;
}

function populateOutline(body: HTMLElement, dialog: HTMLDialogElement) {
  const chapters = dialog.querySelector<HTMLElement>('[data-jumps="chapters"]')!;
  const figures = dialog.querySelector<HTMLElement>('[data-jumps="figures"]')!;
  for (const section of body.querySelectorAll<HTMLElement>(".sec")) {
    const head = section.querySelector<HTMLElement>(".sec-head[id]");
    if (!head) continue;
    const title = head.querySelector("h2")?.textContent ?? "";
    const number = head.querySelector(".sec-no")?.textContent ?? "";
    const chapter = jump(head, number, title);
    chapter.className = "rd-chapter";
    chapters.append(chapter);

    for (const sub of section.querySelectorAll("h3.sub")) {
      const row = sub.closest<HTMLElement>(".row[id]");
      if (!row) continue;
      const title = plainTitle(sub.querySelector(".subzh") ?? sub.querySelector(".suben")) || plainTitle(sub);
      chapters.append(jump(row, plainTitle(sub.querySelector(".subno")), title));
    }

    for (const row of section.querySelectorAll<HTMLElement>(".figrow[id], .auxrow[id]")) {
      const number = plainTitle(row.querySelector(".pmark"));
      const caption = row.querySelector(".aux-title, .cap .zh") ?? row.querySelector(".cap .en, .gist");
      figures.append(jump(row, number, caption ? excerpt(caption) : row.id));
    }

    const board = section.querySelector<HTMLElement>(".board");
    if (!board) continue;
    const parts = board.querySelectorAll<HTMLElement>(":scope > .dg[id], :scope > .ov[id]");
    if (parts.length < 2) continue;
    const index = document.createElement("nav");
    index.className = "rd-guide no-print";
    index.setAttribute("aria-label", title);
    const label = document.createElement("h3");
    label.textContent = "本节内容";
    index.append(label);
    parts.forEach((part, i) => {
      const text = plainTitle(part.querySelector("h3")).split("（")[0];
      index.append(jump(part, String(i + 1).padStart(2, "0"), text));
    });
    // Reserve the last row for a potentially full-width claim table.
    index.style.gridRow = "1 / span " + (parts.length - 1);
    board.classList.add("rd-with-guide");
    board.prepend(index);
  }

  const seg = dialog.querySelector<HTMLElement>(".rd-seg")!;
  if (!figures.children.length) seg.hidden = true;
  const buttons = Array.from(seg.querySelectorAll("button"));
  buttons.forEach((button, idx) => {
    button.addEventListener("click", () => {
      for (const option of buttons) option.setAttribute("aria-pressed", String(option === button));
      seg.style.setProperty("--seg-index", String(idx));
      chapters.hidden = button.dataset.listMode !== "chapters";
      figures.hidden = !chapters.hidden;
    });
  });
  return { chapters, figures };
}

function previews(body: HTMLElement, dialog: HTMLDialogElement) {
  const heading = dialog.querySelector("h2")!;
  const text = dialog.querySelector("p")!;
  const jump = dialog.querySelector("a")!;
  body.addEventListener("click", (event) => {
    if (!(event.target instanceof Element) || event.defaultPrevented || event.button !== 0 ||
        event.metaKey || event.altKey || event.ctrlKey || event.shiftKey) return;
    const link = event.target.closest<HTMLAnchorElement>('a.cite[href^="#"], a.clink[href^="#"]');
    if (!link) return;
    const target = document.getElementById(link.hash.slice(1));
    if (!target || !target.matches(".refs li, .claimlist li") || target.contains(link)) return;
    event.preventDefault();
    const ref = target.matches(".refs li");
    heading.textContent = (ref ? "参考文献 " : "论文主张 ") + link.textContent;
    text.lang = ref ? "en" : "zh-CN";
    text.replaceChildren(excerpt(target));
    jump.href = link.hash;
    dialog.showModal();
  });
}

const linkIcons =
  '<svg class="rd-plink-copy" width="15" height="15" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true">' +
  '<path d="m7 13 6-6M9 5l1-1a4.2 4.2 0 0 1 6 6l-1 1m-4 4-1 1a4.2 4.2 0 0 1-6-6l1-1"/>' +
  "</svg>" +
  '<svg class="rd-plink-check" width="15" height="15" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<path d="M4.5 10.5 8.2 14.2 15.8 6.4"/>' +
  "</svg>";

function paragraphLinks(body: HTMLElement) {
  for (const marker of body.querySelectorAll<HTMLElement>(".row[id] > .L > .pmark")) {
    const row = marker.closest<HTMLElement>(".row")!;
    const link = document.createElement("a");
    link.className = "rd-plink";
    link.href = "#" + encodeURIComponent(row.id);
    link.title = "复制此处链接";
    link.setAttribute("aria-label", link.title + " " + marker.textContent);
    link.innerHTML = linkIcons;
    const status = document.createElement("span");
    status.className = "rd-copy-status";
    status.setAttribute("role", "status");
    marker.after(link, status);
  }

  const timers = new WeakMap<HTMLAnchorElement, number>();
  body.addEventListener("click", async (event) => {
    if (!(event.target instanceof Element) || event.defaultPrevented || event.button !== 0 ||
        !navigator.clipboard || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const link = event.target.closest<HTMLAnchorElement>("a.rd-plink");
    if (!link) return;
    event.preventDefault();
    const status = link.nextElementSibling!;
    try {
      const url = new URL(link.href);
      url.search = "";
      await navigator.clipboard.writeText(url.href);
      link.dataset.copied = "true";
      status.textContent = "链接已复制";
    } catch {
      location.hash = link.hash;
      delete link.dataset.copied;
      status.textContent = "请复制地址栏链接";
    }
    clearTimeout(timers.get(link));
    timers.set(
      link,
      window.setTimeout(() => {
        delete link.dataset.copied;
        status.textContent = "";
      }, 2200)
    );
  });
}

export function readingTools(
  root: HTMLElement,
  nav: HTMLElement,
  links: HTMLAnchorElement[],
  visible: ReadonlySet<HTMLElement>,
  setNotes: (mode: NotesMode, reset: boolean) => void,
  revealNotes: (target: HTMLElement) => void,
  relayout: () => void
) {
  const body = root.querySelector<HTMLElement>(".rd-body")!;
  const outline = root.querySelector<HTMLDialogElement>("#rd-outline")!;
  const settings = root.querySelector<HTMLDialogElement>("#rd-settings")!;
  const reference = root.querySelector<HTMLDialogElement>("#rd-reference")!;
  const currentLabel = nav.querySelector<HTMLElement>(".rd-current-label")!;
  const { chapters, figures } = populateOutline(body, outline);
  previews(body, reference);
  paragraphLinks(body);
  let layoutAnchor: { block: HTMLElement; top: number } | undefined;
  settings.addEventListener("close", () => {
    if (layoutAnchor) anchor.hold(layoutAnchor.block, layoutAnchor.top);
    layoutAnchor = undefined;
  });

  for (const dialog of [outline, settings, reference]) {
    dialog.addEventListener("click", (event) => {
      if (!(event.target instanceof Element)) return;
      if (event.target.closest("[data-close], a")) dialog.close();
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right ||
          event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
    });
  }

  for (const button of nav.querySelectorAll<HTMLButtonElement>("[data-open]")) {
    button.hidden = false;
    button.addEventListener("click", () => {
      const dialog = button.dataset.open === outline.id ? outline : settings;
      if (dialog === settings) {
        const block = anchor.currentBlock();
        if (block) layoutAnchor = { block, top: block.getBoundingClientRect().top };
      }
      dialog.showModal();
      if (dialog === outline) {
        const active = chapters.querySelector<HTMLElement>("a[aria-current]");
        if (figures.hidden && active) {
          chapters.scrollTop = Math.max(0, active.offsetTop - (chapters.clientHeight - active.offsetHeight) / 2);
        }
      }
    });
  }

  function select(index: number) {
    const link = links[index];
    currentLabel.textContent = link ? link.textContent.trim().replace(/^(\d+(?:\.\d+)*)\s*/, "$1 ") : "";
    for (const item of chapters.querySelectorAll("a")) {
      if (link && item.hash === link.hash) item.setAttribute("aria-current", "location");
      else item.removeAttribute("aria-current");
    }
  }

  const narrow = matchMedia("(max-width: 880px)");
  for (const group of settings.querySelectorAll<HTMLElement>("[data-pref]")) {
    const key = group.dataset.pref!;
    const store = "yw-reading-" + key;
    const seg = group.querySelector<HTMLElement>(".rd-seg")!;
    const buttons = Array.from(seg.querySelectorAll("button"));
    let value = key === "notes" && !narrow.matches ? "all" : buttons[0].dataset.value!;
    let chosen = false;
    try {
      const saved = localStorage.getItem(store);
      if (saved && buttons.some((button) => button.dataset.value === saved)) {
        value = saved;
        chosen = true;
      }
    } catch { /* Use defaults if storage is blocked. */ }

    const apply = (reset = false) => {
      buttons.forEach((button, idx) => {
        const active = button.dataset.value === value;
        button.setAttribute("aria-pressed", String(active));
        if (active) seg.style.setProperty("--seg-index", String(idx));
      });
      root.dataset[key] = value;
      if (key === "notes") setNotes(value as NotesMode, reset);
    };
    apply();
    if (key === "notes") narrow.addEventListener("change", () => {
      if (chosen) return;
      value = narrow.matches ? "fold" : "all";
      apply();
    });

    for (const button of buttons) {
      button.addEventListener("click", () => {
        if (value === button.dataset.value && key !== "notes") return;
        value = button.dataset.value!;
        chosen = true;
        try { localStorage.setItem(store, value); } catch { /* Session only. */ }
        apply(true);
        // Preserve the paragraph under the toolbar even when a view change
        // alters the height of previously measured rows above it.
        if (layoutAnchor) anchor.hold(layoutAnchor.block, layoutAnchor.top);
        relayout();
      });
    }
  }

  // The initial fragment can reveal a folded note. Apply the stored
  // reading preferences first, including an explicit choice to hide notes.
  const anchor = createReadingAnchor(root, nav, visible, revealNotes);
  root.classList.add("rd-ready");
  return { select, align: anchor.align };
}
