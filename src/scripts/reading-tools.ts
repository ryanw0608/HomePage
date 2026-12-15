import { trackPosition } from "./reading-position";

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

  const buttons = dialog.querySelectorAll<HTMLButtonElement>("[data-list-mode]");
  if (!figures.children.length) dialog.querySelector<HTMLElement>(".rd-seg")!.hidden = true;
  for (const button of buttons) {
    button.addEventListener("click", () => {
      for (const option of buttons) option.setAttribute("aria-pressed", String(option === button));
      chapters.hidden = button.dataset.listMode !== "chapters";
      figures.hidden = !chapters.hidden;
    });
  }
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

function paragraphLinks(body: HTMLElement) {
  for (const marker of body.querySelectorAll<HTMLElement>(".row[id] > .L > .pmark")) {
    const row = marker.closest<HTMLElement>(".row")!;
    const link = document.createElement("a");
    link.href = "#" + encodeURIComponent(row.id);
    link.title = "复制此处链接";
    link.setAttribute("aria-label", link.title + " " + marker.textContent);
    link.innerHTML = '<svg width="15" height="15" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="m7 13 6-6M9 5l1-1a4.2 4.2 0 0 1 6 6l-1 1m-4 4-1 1a4.2 4.2 0 0 1-6-6l1-1"/></svg>';
    const status = document.createElement("span");
    status.setAttribute("role", "status");
    marker.after(link, status);
    let timer: number;
    link.addEventListener("click", async (event) => {
      if (!navigator.clipboard || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      try {
        const url = new URL(link.href);
        url.search = "";
        await navigator.clipboard.writeText(url.href);
        status.textContent = "链接已复制";
      } catch {
        location.hash = link.hash;
        status.textContent = "请复制地址栏链接";
      }
      clearTimeout(timer);
      timer = window.setTimeout(() => { status.textContent = ""; }, 2400);
    });
  }
}

export function readingTools(root: HTMLElement, nav: HTMLElement, links: HTMLAnchorElement[],
  setNotes: (mode: NotesMode, reset: boolean) => void,
  revealNotes: (target: HTMLElement) => void, relayout: () => void) {
  const body = root.querySelector<HTMLElement>(".rd-body")!;
  const outline = root.querySelector<HTMLDialogElement>("#rd-outline")!;
  const settings = root.querySelector<HTMLDialogElement>("#rd-settings")!;
  const reference = root.querySelector<HTMLDialogElement>("#rd-reference")!;
  const current = nav.querySelector<HTMLElement>(".rd-current")!;
  const { chapters, figures } = populateOutline(body, outline);
  previews(body, reference);
  paragraphLinks(body);
  let bookmark: { block: HTMLElement; top: number } | undefined;
  settings.addEventListener("close", () => {
    if (bookmark) position.hold(bookmark.block, bookmark.top);
    bookmark = undefined;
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
        const block = position.currentBlock();
        if (block) bookmark = { block, top: block.getBoundingClientRect().top };
      }
      dialog.showModal();
      if (dialog === outline) {
        const active = chapters.querySelector("a[aria-current]");
        if (figures.hidden && active) {
          const delta = active.getBoundingClientRect().top - chapters.getBoundingClientRect().top;
          chapters.scrollTop += delta - (chapters.clientHeight - active.clientHeight) / 2;
        }
      }
    });
  }

  function select(index: number) {
    const link = links[index];
    current.textContent = link ? link.textContent.trim().replace(/^(\d+)/, "$1 ") : "跳转章节";
    for (const item of chapters.querySelectorAll("a")) {
      if (link && item.hash === link.hash) item.setAttribute("aria-current", "location");
      else item.removeAttribute("aria-current");
    }
  }

  const narrow = matchMedia("(max-width: 880px)");
  for (const group of settings.querySelectorAll<HTMLElement>("[data-pref]")) {
    const key = group.dataset.pref!;
    const store = "yw-reading-" + key;
    const buttons = Array.from(group.querySelectorAll<HTMLButtonElement>("button"));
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
      for (const button of buttons) button.setAttribute("aria-pressed", String(button.dataset.value === value));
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
        if (bookmark) position.hold(bookmark.block, bookmark.top);
        relayout();
      });
    }
  }

  // The initial fragment can reveal a folded note. Apply the stored
  // reading preferences first, including an explicit choice to hide notes.
  const position = trackPosition(root, nav, revealNotes);
  root.classList.add("rd-ready");
  return { select, update: position.update };
}
