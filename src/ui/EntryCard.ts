import type { Entry } from "../domain/Entry.js";

export interface EntryCardActions {
  readonly onCopy: (entry: Entry) => void;
  readonly onEdit: (entry: Entry) => void;
  readonly onDelete: (entry: Entry) => void;
  readonly onMoveToTop: (entry: Entry) => void;
}

let tooltipSequence = 0;

export function createEntryCard(
  entry: Entry,
  actions: EntryCardActions,
  entryList: HTMLElement,
): HTMLElement {
  const card = document.createElement("article");
  card.className = "entry-card";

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
  preview.tabIndex = 0;

  const tooltip = document.createElement("div");
  tooltip.className = "value-tooltip";
  tooltip.id = `entry-tooltip-${++tooltipSequence}`;
  tooltip.setAttribute("role", "tooltip");
  tooltip.textContent = entry.value;
  preview.setAttribute("aria-describedby", tooltip.id);
  preview.addEventListener("pointerenter", () =>
    card.classList.add("show-value-tooltip"),
  );
  preview.addEventListener("focus", () =>
    card.classList.add("show-value-tooltip"),
  );
  card.addEventListener("pointerleave", () =>
    card.classList.remove("show-value-tooltip"),
  );
  card.addEventListener("focusout", (event) => {
    if (
      !(event.relatedTarget instanceof Node) ||
      !card.contains(event.relatedTarget)
    ) {
      card.classList.remove("show-value-tooltip");
    }
  });

  const controls = document.createElement("div");
  controls.className = "entry-controls";
  const copy = document.createElement("button");
  copy.className = "entry-action copy-action";
  copy.type = "button";
  copy.textContent = "Copy";
  copy.addEventListener("click", () => actions.onCopy(entry));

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
    createMenuItem("Move to top", () => actions.onMoveToTop(entry)),
    createMenuItem("Delete", () => actions.onDelete(entry), true),
  );

  menuToggle.addEventListener("click", () => {
    if (!menu.hidden) {
      closeActionMenus(entryList);
      return;
    }

    closeActionMenus(entryList);
    card.classList.remove("show-value-tooltip");
    menu.hidden = false;
    card.classList.add("has-open-menu");
    menuToggle.setAttribute("aria-expanded", "true");
    positionMenu(menu, menuToggle, entryList);
  });

  menuWrap.append(menuToggle, menu);
  controls.append(copy, menuWrap);
  card.append(heading, preview, tooltip, controls);
  return card;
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
