import type { Entry } from "../domain/Entry.js";

export interface EntryCardActions {
  readonly onCopy: (entry: Entry) => Promise<boolean>;
  readonly onPaste: (entry: Entry) => void;
  readonly onEdit: (entry: Entry) => void;
  readonly onDelete: (entry: Entry) => void;
}

let tooltipSequence = 0;
let activeTooltip: HTMLElement | null = null;
let activeTooltipCard: HTMLElement | null = null;
let activeTooltipHideTimer: number | undefined;

function clearTooltipHideTimer(): void {
  if (activeTooltipHideTimer === undefined) return;
  window.clearTimeout(activeTooltipHideTimer);
  activeTooltipHideTimer = undefined;
}

export function hideVisibleValueTooltip(): void {
  clearTooltipHideTimer();
  activeTooltipCard?.classList.remove("show-value-tooltip");
  activeTooltipCard
    ?.querySelector(".value-preview-button")
    ?.removeAttribute("aria-describedby");
  activeTooltip?.remove();
  activeTooltip = null;
  activeTooltipCard = null;
}

export function createEntryCard(
  entry: Entry,
  actions: EntryCardActions,
  entryList: HTMLElement,
): HTMLElement {
  const card = document.createElement("article");
  card.className = "entry-card";
  card.draggable = true;
  card.dataset.entryId = entry.id;

  const heading = document.createElement("div");
  heading.className = "entry-heading";
  const name = document.createElement("h2");
  name.className = "entry-name";
  name.textContent = entry.name;
  name.title = entry.name;
  heading.append(name);

  const preview = document.createElement("p");
  preview.className = "entry-preview";
  preview.textContent = entry.value;

  const tooltip = document.createElement("div");
  tooltip.className = "value-tooltip";
  tooltip.id = `entry-tooltip-${++tooltipSequence}`;
  tooltip.setAttribute("role", "tooltip");
  tooltip.draggable = false;
  tooltip.textContent = entry.value;
  const previewButton = document.createElement("button");
  previewButton.className = "icon-button value-preview-button";
  previewButton.type = "button";
  previewButton.textContent = "ⓘ";
  previewButton.hidden = true;
  previewButton.title = `Preview full value for ${entry.name}`;
  previewButton.setAttribute(
    "aria-label",
    `Preview full value for ${entry.name}`,
  );

  const showTooltip = (): void => {
    hideVisibleValueTooltip();
    previewButton.setAttribute("aria-describedby", tooltip.id);
    card.classList.add("show-value-tooltip");
    tooltip.classList.add("is-visible");
    activeTooltip = tooltip;
    activeTooltipCard = card;
    document.body.append(tooltip);
    positionTooltip(tooltip, previewButton, card);
  };
  const hideTooltip = (): void => {
    clearTooltipHideTimer();
    card.classList.remove("show-value-tooltip");
    previewButton.removeAttribute("aria-describedby");
    tooltip.remove();
    if (activeTooltip === tooltip) {
      activeTooltip = null;
      activeTooltipCard = null;
    }
  };
  const scheduleHideTooltip = (): void => {
    clearTooltipHideTimer();
    activeTooltipHideTimer = window.setTimeout(hideTooltip, 180);
  };
  previewButton.addEventListener("pointerenter", showTooltip);
  previewButton.addEventListener("focus", showTooltip);
  card.addEventListener("pointerleave", scheduleHideTooltip);
  tooltip.addEventListener("pointerenter", clearTooltipHideTimer);
  tooltip.addEventListener("pointerleave", scheduleHideTooltip);
  card.addEventListener("focusout", (event) => {
    if (
      !(event.relatedTarget instanceof Node) ||
      !card.contains(event.relatedTarget)
    ) {
      hideTooltip();
    }
  });

  const tagList = document.createElement("div");
  tagList.className = "entry-tags";
  for (const tag of entry.tags ?? []) {
    const badge = document.createElement("span");
    badge.className = "entry-tag";
    badge.textContent = tag;
    tagList.append(badge);
  }

  const controls = document.createElement("div");
  controls.className = "entry-controls";
  const copy = document.createElement("button");
  copy.className = "entry-action copy-action entry-icon-action";
  copy.type = "button";
  copy.innerHTML =
    '<svg aria-hidden="true" viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="13" rx="2"></rect><path d="M16 8V5a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h2"></path></svg>';
  copy.title = `Copy ${entry.name}`;
  copy.setAttribute("aria-label", `Copy ${entry.name}`);

  const paste = document.createElement("button");
  paste.className = "entry-action entry-icon-action entry-paste-action";
  paste.type = "button";
  paste.innerHTML =
    '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M9 4H6a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-3"></path><rect x="9" y="2" width="6" height="4" rx="1"></rect><path d="M12 9v7m-3-3 3 3 3-3"></path></svg>';
  paste.title = `Paste ${entry.name} into the active field`;
  paste.setAttribute("aria-label", paste.title);
  paste.hidden = true;
  paste.addEventListener("click", () => actions.onPaste(entry));
  let pasteHideTimer: number | undefined;
  copy.addEventListener("click", () => {
    void actions.onCopy(entry).then((copied) => {
      if (!copied) return;
      paste.hidden = false;
      if (pasteHideTimer !== undefined) window.clearTimeout(pasteHideTimer);
      pasteHideTimer = window.setTimeout(() => {
        paste.hidden = true;
        pasteHideTimer = undefined;
      }, 10_000);
    });
  });

  const menuWrap = document.createElement("div");
  menuWrap.className = "entry-menu-wrap";
  const menuToggle = document.createElement("button");
  menuToggle.className = "icon-button menu-toggle";
  menuToggle.type = "button";
  menuToggle.textContent = "⋯";
  menuToggle.setAttribute("aria-label", `More options for ${entry.name}`);
  menuToggle.setAttribute("aria-haspopup", "menu");
  menuToggle.setAttribute("aria-expanded", "false");

  const menu = document.createElement("div");
  menu.className = "action-menu";
  menu.setAttribute("role", "menu");
  menu.hidden = true;
  menu.append(
    createMenuItem("Edit", () => {
      closeActionMenus(entryList);
      actions.onEdit(entry);
    }),
    createMenuItem("Delete", () => actions.onDelete(entry), true),
  );

  menuToggle.addEventListener("click", () => {
    if (!menu.hidden) {
      closeActionMenus(entryList);
      return;
    }

    closeActionMenus(entryList);
    hideTooltip();
    menu.hidden = false;
    card.classList.add("has-open-menu");
    menuToggle.setAttribute("aria-expanded", "true");
    positionMenu(menu, menuToggle, entryList);
  });

  menuWrap.append(menuToggle, menu);
  controls.append(copy, paste, menuWrap, previewButton);
  card.append(heading, preview);
  if (tagList.childElementCount > 0) card.append(tagList);
  card.append(controls);
  requestAnimationFrame(() => {
    previewButton.hidden = !isPreviewClipped(preview);
  });
  return card;
}

function positionTooltip(
  tooltip: HTMLElement,
  trigger: HTMLElement,
  card: HTMLElement,
): void {
  const cardBounds = card.getBoundingClientRect();
  const triggerBounds = trigger.getBoundingClientRect();
  const width = Math.min(
    Math.max(1, cardBounds.width - 24),
    Math.max(1, window.innerWidth - 24),
  );
  const left = Math.min(
    Math.max(12, cardBounds.left + 12),
    window.innerWidth - width - 12,
  );
  const maxHeight = Math.max(
    80,
    Math.min(window.innerHeight * 0.6, window.innerHeight - 24),
  );
  tooltip.style.width = `${width}px`;
  tooltip.style.left = `${left}px`;
  tooltip.style.right = "auto";
  tooltip.style.maxHeight = `${maxHeight}px`;

  const tooltipHeight = tooltip.getBoundingClientRect().height;
  const belowSpace = window.innerHeight - triggerBounds.bottom - 12;
  const aboveSpace = triggerBounds.top - 12;
  const placeBelow = belowSpace >= tooltipHeight || belowSpace >= aboveSpace;
  const top = placeBelow
    ? Math.min(
        triggerBounds.bottom + 5,
        window.innerHeight - tooltipHeight - 12,
      )
    : Math.max(12, triggerBounds.top - tooltipHeight - 5);
  tooltip.style.top = `${top}px`;
}

/** A preview only needs its full-value tooltip when CSS has clipped some text. */
function isPreviewClipped(preview: HTMLElement): boolean {
  return (
    preview.scrollHeight > preview.clientHeight + 1 ||
    preview.scrollWidth > preview.clientWidth + 1
  );
}

export function closeActionMenus(container: HTMLElement): void {
  container
    .querySelectorAll<HTMLElement>(".action-menu:not([hidden])")
    .forEach((menu) => {
      menu.hidden = true;
      menu.classList.remove("opens-up");
      menu.style.removeProperty("max-height");
      menu.parentElement
        ?.querySelector(".menu-toggle")
        ?.setAttribute("aria-expanded", "false");
      menu.parentElement?.parentElement?.classList.remove("has-open-menu");
    });
}

function createMenuItem(
  label: string,
  action: () => void,
  danger = false,
): HTMLButtonElement {
  const button = document.createElement("button");
  button.type = "button";
  button.className = `menu-item${danger ? " danger" : ""}`;
  button.setAttribute("role", "menuitem");
  button.textContent = label;
  button.addEventListener("click", action);
  return button;
}

function positionMenu(
  menu: HTMLElement,
  toggle: HTMLElement,
  entryList: HTMLElement,
): void {
  const listBounds = entryList.getBoundingClientRect();
  const toggleBounds = toggle.getBoundingClientRect();
  const menuHeight = menu.getBoundingClientRect().height;
  const spaceBelow = listBounds.bottom - toggleBounds.bottom - 8;
  const spaceAbove = toggleBounds.top - listBounds.top - 8;
  const opensUp = menuHeight > spaceBelow && spaceAbove > spaceBelow;
  const availableSpace = opensUp ? spaceAbove : spaceBelow;

  menu.classList.toggle("opens-up", opensUp);
  menu.style.maxHeight = `${Math.max(48, Math.min(menuHeight, availableSpace))}px`;
}
