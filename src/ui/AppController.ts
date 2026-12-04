import type { Entry } from "../domain/Entry.js";
import { BackupService } from "../services/BackupService.js";
import { ClipboardService } from "../services/ClipboardService.js";
import { EntryService } from "../services/EntryService.js";
import { SearchService } from "../services/SearchService.js";
import { TagService } from "../services/TagService.js";
import { ThemeService, type Theme } from "../services/ThemeService.js";
import { VoiceSearchService } from "../services/VoiceSearchService.js";
import {
  closeActionMenus,
  createEntryCard,
  hideVisibleValueTooltip,
} from "./EntryCard.js";
import { getElement, Toast } from "./dom.js";

interface EntryListPosition {
  readonly scrollTop: number;
  readonly anchorIds: readonly string[];
  readonly anchorOffset: number;
}

export class AppController {
  private readonly form = getElement<HTMLFormElement>("#entry-form");
  private readonly nameInput = getElement<HTMLInputElement>("#entry-name");
  private readonly valueInput = getElement<HTMLTextAreaElement>("#entry-value");
  private readonly tagSelect = getElement<HTMLSelectElement>("#entry-tag");
  private readonly searchInput = getElement<HTMLInputElement>("#search");
  private readonly tagFilterList = getElement<HTMLElement>("#tag-filter-list");
  private readonly tagFilterPanel =
    getElement<HTMLElement>("#tag-filter-panel");
  private readonly tagFilterPicker =
    getElement<HTMLElement>("#tag-filter-picker");
  private readonly tagPanel = getElement<HTMLElement>("#tag-panel");
  private readonly tagCreateForm =
    getElement<HTMLFormElement>("#tag-create-form");
  private readonly tagNameInput = getElement<HTMLInputElement>("#new-tag-name");
  private readonly tagCatalog = getElement<HTMLElement>("#tag-catalog");
  private readonly topActionsButton = getElement<HTMLButtonElement>(
    "#top-actions-toggle",
  );
  private readonly topActionsMenu =
    getElement<HTMLElement>("#top-actions-menu");
  private readonly entryList = getElement<HTMLElement>("#entry-list");
  private readonly emptyState = getElement<HTMLElement>("#empty-state");
  private readonly emptyTitle = getElement<HTMLElement>("#empty-title");
  private readonly emptyCopy = getElement<HTMLElement>("#empty-copy");
  private readonly emptyAddButton = getElement<HTMLButtonElement>("#empty-add");
  private readonly countLabel = getElement<HTMLElement>("#entry-count");
  private readonly importFile = getElement<HTMLInputElement>("#import-file");
  private readonly voiceButton = getElement<HTMLButtonElement>("#voice-search");
  private readonly voiceIndicator = getElement<HTMLElement>("#voice-indicator");
  private readonly voiceStatus = getElement<HTMLElement>("#voice-status");
  private readonly voiceNotesPanel =
    getElement<HTMLElement>("#voice-notes-panel");
  private readonly voiceNotesText =
    getElement<HTMLTextAreaElement>("#voice-notes-text");
  private readonly voiceNotesListenButton = getElement<HTMLButtonElement>(
    "#voice-notes-listen",
  );
  private readonly voiceNotesIndicator = getElement<HTMLElement>(
    "#voice-notes-indicator",
  );
  private readonly voiceNotesLabel =
    getElement<HTMLElement>("#voice-notes-label");
  private readonly voiceNotesStatus = getElement<HTMLElement>(
    "#voice-notes-status",
  );
  private readonly themeButton = getElement<HTMLButtonElement>("#theme-toggle");
  private readonly toast = new Toast(getElement<HTMLElement>("#toast"));
  private readonly voiceSearch: VoiceSearchService;
  private readonly voiceNotesCapture: VoiceSearchService;
  private readonly theme: ThemeService;
  private editingId: string | null = null;
  private editingTagName: string | null = null;
  private voiceBaseQuery = "";
  private voiceNotesBaseText = "";
  private readonly selectedTags = new Set<string>();
  private draggedEntryId: string | null = null;
  private dragPointerY: number | null = null;
  private autoScrollFrame: number | null = null;
  private previousScrollFrameTime = 0;

  constructor(
    private readonly entries: EntryService,
    private readonly search: SearchService,
    private readonly clipboard: ClipboardService,
    private readonly backups: BackupService,
    private readonly tags: TagService,
  ) {
    this.theme = new ThemeService((selectedTheme) =>
      this.updateThemeButton(selectedTheme),
    );
    this.voiceSearch = new VoiceSearchService({
      onTranscript: (transcript) => {
        this.searchInput.value = this.search.appendVoiceTranscript(
          this.voiceBaseQuery,
          transcript,
        );
        this.render();
      },
      onStatus: (status) => {
        this.voiceStatus.textContent = status;
        if (status.startsWith("Preparing")) this.setVoiceState("preparing");
        else if (
          status.startsWith("Listening") ||
          status.startsWith("Searching")
        ) {
          this.setVoiceState("listening");
        } else if (status.startsWith("Stopping")) {
          this.setVoiceState("stopping");
        } else if (!this.voiceSearch.isListening) {
          this.setVoiceState("idle");
        }
      },
      onListeningChange: (isListening) => {
        this.voiceButton.classList.toggle("is-listening", isListening);
        this.voiceButton.setAttribute("aria-pressed", String(isListening));
        this.setVoiceState(isListening ? "listening" : "idle");
      },
      onPreparingChange: (isPreparing) => {
        this.voiceButton.disabled = isPreparing;
        if (isPreparing) this.setVoiceState("preparing");
        else if (this.voiceSearch.isListening) this.setVoiceState("listening");
        else this.setVoiceState("idle");
      },
      onError: (message) => this.toast.show(message),
    });
    this.voiceNotesCapture = new VoiceSearchService(
      {
        onTranscript: (transcript) => {
          this.voiceNotesText.value = this.search.appendVoiceTranscript(
            this.voiceNotesBaseText,
            transcript,
          );
        },
        onStatus: (status) => {
          this.voiceNotesStatus.textContent = status;
          if (status.startsWith("Preparing"))
            this.setVoiceNotesState("preparing");
          else if (
            status.startsWith("Listening") ||
            status.startsWith("Transcribing")
          ) {
            this.setVoiceNotesState("listening");
          } else if (status.startsWith("Stopping")) {
            this.setVoiceNotesState("stopping");
          } else if (!this.voiceNotesCapture.isListening) {
            this.setVoiceNotesState("idle");
          }
        },
        onListeningChange: (isListening) => {
          this.voiceNotesListenButton.setAttribute(
            "aria-pressed",
            String(isListening),
          );
          this.setVoiceNotesState(isListening ? "listening" : "idle");
        },
        onPreparingChange: (isPreparing) => {
          this.voiceNotesListenButton.disabled = isPreparing;
          if (isPreparing) this.setVoiceNotesState("preparing");
          else if (this.voiceNotesCapture.isListening)
            this.setVoiceNotesState("listening");
          else this.setVoiceNotesState("idle");
        },
        onError: (message) => this.toast.show(message),
      },
      "transcription",
    );
  }

  async start(): Promise<void> {
    this.attachEventHandlers();
    try {
      await Promise.all([this.entries.initialize(), this.theme.initialize()]);
      await this.tags.initialize(this.entries.all);
      this.render();
    } catch {
      this.toast.show("Could not load your saved items.");
    }
  }

  private attachEventHandlers(): void {
    this.topActionsButton.addEventListener("click", () => {
      this.setTopActionsMenuOpen(this.topActionsMenu.hidden);
    });
    this.themeButton.addEventListener("click", () => {
      this.closeTopActionsMenu();
      void this.theme
        .toggle()
        .catch(() => this.toast.show("Could not save your theme preference."));
    });
    getElement<HTMLButtonElement>("#add-toggle").addEventListener(
      "click",
      () => {
        if (this.form.hidden) this.openForm();
        else this.closeForm();
        this.closeTopActionsMenu();
      },
    );
    this.emptyAddButton.addEventListener("click", () => this.openForm());
    getElement<HTMLButtonElement>("#cancel-edit").addEventListener(
      "click",
      () => this.closeForm(),
    );
    this.form.addEventListener("submit", (event) => void this.saveForm(event));
    this.searchInput.addEventListener("input", () => this.render());
    getElement<HTMLButtonElement>("#manage-tags").addEventListener(
      "click",
      () => {
        this.closeTopActionsMenu();
        this.closeVoiceNotes();
        this.tagFilterPanel.hidden = true;
        this.tagPanel.hidden = !this.tagPanel.hidden;
        this.resetTagForm();
        if (this.tagPanel.hidden) return;
        this.form.hidden = true;
        this.tagNameInput.focus();
      },
    );
    getElement<HTMLButtonElement>("#close-tag-filter").addEventListener(
      "click",
      () => {
        this.tagFilterPanel.hidden = true;
      },
    );
    getElement<HTMLButtonElement>("#voice-notes-open").addEventListener(
      "click",
      () => {
        this.closeTopActionsMenu();
        if (this.voiceNotesPanel.hidden) {
          this.voiceSearch.stop();
          this.tagFilterPanel.hidden = true;
          this.voiceNotesPanel.hidden = false;
          this.form.hidden = true;
          this.tagPanel.hidden = true;
          this.voiceNotesText.focus();
        } else {
          this.closeVoiceNotes();
        }
      },
    );
    getElement<HTMLButtonElement>("#close-voice-notes").addEventListener(
      "click",
      () => this.closeVoiceNotes(),
    );
    this.voiceNotesListenButton.addEventListener("click", () => {
      if (this.voiceNotesCapture.isListening) {
        this.voiceNotesCapture.stop();
      } else {
        this.voiceNotesBaseText = this.voiceNotesText.value;
        void this.voiceNotesCapture.start().catch((error: unknown) => {
          this.toast.show(
            error instanceof Error
              ? error.message
              : "Could not start voice transcription.",
          );
        });
      }
    });
    getElement<HTMLButtonElement>("#voice-notes-copy").addEventListener(
      "click",
      () => void this.copyVoiceNotes(),
    );
    getElement<HTMLButtonElement>("#voice-notes-clear").addEventListener(
      "click",
      () => this.clearVoiceNotes(),
    );
    getElement<HTMLButtonElement>("#close-tags").addEventListener(
      "click",
      () => {
        this.resetTagForm();
        this.tagPanel.hidden = true;
      },
    );
    getElement<HTMLButtonElement>("#cancel-tag-edit").addEventListener(
      "click",
      () => this.resetTagForm(),
    );
    this.tagCreateForm.addEventListener(
      "submit",
      (event) => void this.createTag(event),
    );
    this.tagFilterList.addEventListener("click", (event) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (target.closest("[data-open-tag-picker]")) {
        this.tagPanel.hidden = true;
        this.form.hidden = true;
        this.closeVoiceNotes();
        this.tagFilterPanel.hidden = false;
        this.tagFilterPicker
          .querySelector<HTMLButtonElement>("[data-clear-tag-filters]")
          ?.focus();
      }
    });
    this.searchInput.addEventListener("keydown", (event) => {
      if (event.key !== "Escape") return;
      this.searchInput.value = "";
      this.render();
    });

    this.voiceButton.addEventListener("click", () => {
      if (this.voiceSearch.isListening) {
        this.voiceSearch.stop();
      } else {
        this.voiceBaseQuery = this.searchInput.value;
        void this.voiceSearch.start().catch((error: unknown) => {
          this.toast.show(
            error instanceof Error
              ? error.message
              : "Could not start voice search.",
          );
        });
      }
    });

    getElement<HTMLButtonElement>("#export-data").addEventListener(
      "click",
      () => {
        this.closeTopActionsMenu();
        this.exportBackup();
      },
    );
    getElement<HTMLButtonElement>("#import-trigger").addEventListener(
      "click",
      () => {
        this.closeTopActionsMenu();
        this.importFile.click();
      },
    );
    this.importFile.addEventListener(
      "change",
      (event) => void this.importBackup(event),
    );

    this.entryList.addEventListener("dragstart", (event) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const card = target.closest<HTMLElement>(".entry-card");
      const entryId = card?.dataset.entryId;
      if (!card || !entryId) return;
      if (
        target.closest(
          "button, a, input, textarea, select, [contenteditable='true']",
        )
      ) {
        event.preventDefault();
        return;
      }

      this.draggedEntryId = entryId;
      this.dragPointerY = event.clientY;
      event.dataTransfer?.setData("text/plain", entryId);
      if (event.dataTransfer) event.dataTransfer.effectAllowed = "move";
      this.setDragPreview(event, card);
      card.classList.add("is-dragging");
    });
    this.entryList.addEventListener("dragover", (event) => {
      const card = this.getDropTarget(event.target);
      if (
        !this.draggedEntryId ||
        !card ||
        card.dataset.entryId === this.draggedEntryId
      )
        return;

      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
      this.dragPointerY = event.clientY;
      this.startAutoScroll();
      this.clearDropIndicators();
      const placement = this.getDropPlacement(event, card);
      card.classList.add(placement === "before" ? "drop-before" : "drop-after");
    });
    this.entryList.addEventListener("drop", (event) => {
      const card = this.getDropTarget(event.target);
      const entryId = card?.dataset.entryId;
      if (!this.draggedEntryId || !entryId || entryId === this.draggedEntryId)
        return;

      event.preventDefault();
      const placement = this.getDropPlacement(event, card);
      const draggedEntryId = this.draggedEntryId;
      this.clearDragState();
      void this.moveEntry(draggedEntryId, entryId, placement);
    });
    this.entryList.addEventListener("dragend", () => this.clearDragState());
    this.entryList.addEventListener("scroll", hideVisibleValueTooltip, {
      passive: true,
    });
    this.entryList.addEventListener("dragleave", (event) => {
      if (
        event.relatedTarget instanceof Node &&
        this.entryList.contains(event.relatedTarget)
      )
        return;
      this.dragPointerY = null;
      if (this.autoScrollFrame !== null)
        window.cancelAnimationFrame(this.autoScrollFrame);
      this.autoScrollFrame = null;
    });

    document.addEventListener("keydown", (event) =>
      this.handleDocumentKeydown(event),
    );
    document.addEventListener("click", (event) => {
      const target = event.target;
      if (
        !(target instanceof Element) ||
        !target.closest(".top-actions-wrap")
      ) {
        this.closeTopActionsMenu();
      }
      if (!(target instanceof Element) || !target.closest(".entry-menu-wrap")) {
        closeActionMenus(this.entryList);
      }
    });
  }

  private setTopActionsMenuOpen(isOpen: boolean): void {
    this.topActionsMenu.hidden = !isOpen;
    this.topActionsButton.setAttribute("aria-expanded", String(isOpen));
    this.topActionsButton.setAttribute(
      "aria-label",
      isOpen ? "Close actions menu" : "Open actions menu",
    );
  }

  private closeTopActionsMenu(): void {
    this.setTopActionsMenuOpen(false);
  }

  private setVoiceNotesState(
    state: "idle" | "preparing" | "listening" | "stopping",
  ): void {
    const labels = {
      idle: { label: "Start voice transcription", button: "Speak" },
      preparing: { label: "Preparing voice transcription", button: "Starting" },
      listening: { label: "Stop voice transcription", button: "Stop" },
      stopping: { label: "Stopping voice transcription", button: "Stopping" },
    } as const;
    this.voiceNotesListenButton.dataset.state = state;
    this.voiceNotesListenButton.setAttribute("aria-label", labels[state].label);
    this.voiceNotesListenButton.title = labels[state].label;
    this.voiceNotesLabel.textContent = labels[state].button;
    this.voiceNotesIndicator.textContent = "";
  }

  private closeVoiceNotes(): void {
    this.voiceNotesPanel.hidden = true;
    this.voiceNotesCapture.stop();
  }

  private clearVoiceNotes(): void {
    this.voiceNotesCapture.stop(true);
    this.voiceNotesBaseText = "";
    this.voiceNotesText.value = "";
    this.voiceNotesText.focus();
  }

  private async copyVoiceNotes(): Promise<void> {
    const text = this.voiceNotesText.value.trim();
    if (!text) {
      this.toast.show("There is no voice note to copy yet.");
      return;
    }
    try {
      await this.clipboard.copy(this.voiceNotesText.value);
      this.toast.show("Voice note copied.");
    } catch {
      this.toast.show("Could not access the clipboard. Try again.");
    }
  }

  private updateThemeButton(theme: Theme): void {
    const isDark = theme === "dark";
    const nextTheme = isDark ? "light" : "dark";
    this.themeButton.textContent = isDark ? "Light mode" : "Dark mode";
    this.themeButton.setAttribute("aria-pressed", String(isDark));
    this.themeButton.setAttribute("aria-label", `Switch to ${nextTheme} mode`);
    this.themeButton.title = `Switch to ${nextTheme} mode`;
  }

  private setVoiceState(
    state: "idle" | "preparing" | "listening" | "stopping",
  ): void {
    const labels = {
      idle: "Search by voice",
      preparing: "Starting voice search",
      listening: "Stop voice search",
      stopping: "Stopping voice search",
    } as const;
    this.voiceButton.dataset.state = state;
    this.voiceButton.setAttribute("aria-label", labels[state]);
    this.voiceButton.title = labels[state];
    this.voiceIndicator.textContent = "";
  }

  private render(
    previousPositions?: ReadonlyMap<string, { left: number; top: number }>,
    previousListPosition?: EntryListPosition,
  ): void {
    const allEntries = this.entries.all;
    this.renderTagChoices(allEntries);
    const matchingEntries = this.search.filter(
      allEntries,
      this.searchInput.value,
      [...this.selectedTags],
    );
    this.countLabel.textContent = `${allEntries.length} ${allEntries.length === 1 ? "item" : "items"}`;
    hideVisibleValueTooltip();
    this.entryList.replaceChildren();

    const hasResults = matchingEntries.length > 0;
    const hasNoEntries = allEntries.length === 0;
    this.entryList.hidden = !hasResults;
    this.emptyState.hidden = hasResults;
    this.emptyAddButton.hidden = !hasNoEntries;

    if (hasNoEntries) {
      this.emptyTitle.textContent = "Nothing saved yet";
      this.emptyCopy.textContent =
        "Add your first detail or answer. It will stay on this device.";
    } else if (!hasResults) {
      this.emptyTitle.textContent = "No matching items";
      this.emptyCopy.textContent = "Try another search, or add a new item.";
    }

    const cards = matchingEntries.map((entry) =>
      createEntryCard(
        entry,
        {
          onCopy: (item) => void this.copyEntry(item),
          onEdit: (item) => this.openForm(item),
          onDelete: (item) => void this.deleteEntry(item),
        },
        this.entryList,
      ),
    );
    this.entryList.append(...cards);
    if (previousListPosition)
      this.restoreEntryListPosition(previousListPosition);
    if (previousPositions) this.animateCardPositions(previousPositions);
  }

  private captureEntryListPosition(): EntryListPosition {
    const listBounds = this.entryList.getBoundingClientRect();
    const cards = Array.from(
      this.entryList.querySelectorAll<HTMLElement>(".entry-card"),
    );
    const visibleStart = cards.findIndex(
      (card) => card.getBoundingClientRect().bottom > listBounds.top,
    );
    const anchorCards = visibleStart < 0 ? [] : cards.slice(visibleStart);
    const firstAnchor = anchorCards[0];

    return {
      scrollTop: this.entryList.scrollTop,
      anchorIds: anchorCards
        .map((card) => card.dataset.entryId)
        .filter((id): id is string => Boolean(id)),
      anchorOffset: firstAnchor
        ? firstAnchor.getBoundingClientRect().top - listBounds.top
        : 0,
    };
  }

  private restoreEntryListPosition(position: EntryListPosition): void {
    const listBounds = this.entryList.getBoundingClientRect();
    const anchor = position.anchorIds
      .map((id) =>
        this.entryList.querySelector<HTMLElement>(
          `.entry-card[data-entry-id="${CSS.escape(id)}"]`,
        ),
      )
      .find((card): card is HTMLElement => card !== null);

    if (anchor) {
      const currentOffset = anchor.getBoundingClientRect().top - listBounds.top;
      this.entryList.scrollTop += currentOffset - position.anchorOffset;
      return;
    }

    const maxScroll = this.entryList.scrollHeight - this.entryList.clientHeight;
    this.entryList.scrollTop = Math.min(
      position.scrollTop,
      Math.max(0, maxScroll),
    );
  }

  private renderTagChoices(entries: readonly Entry[]): void {
    const uniqueTags = new Map<string, string>(
      this.tags.all.map((tag) => [tag.toLocaleLowerCase(), tag]),
    );
    for (const entry of entries) {
      for (const tag of entry.tags ?? []) {
        const key = tag.toLocaleLowerCase();
        if (!uniqueTags.has(key)) uniqueTags.set(key, tag);
      }
    }

    const tags = [...uniqueTags.values()].sort((first, second) =>
      first.localeCompare(second),
    );
    for (const selectedTag of this.selectedTags) {
      if (!tags.some((tag) => sameTag(tag, selectedTag)))
        this.selectedTags.delete(selectedTag);
    }

    const allTagsButton = document.createElement("button");
    allTagsButton.type = "button";
    allTagsButton.className = "tag-filter-chip";
    allTagsButton.textContent = "All";
    allTagsButton.setAttribute(
      "aria-pressed",
      String(this.selectedTags.size === 0),
    );
    allTagsButton.addEventListener("click", () => {
      this.selectedTags.clear();
      this.render();
    });

    const visibleTags = tags.slice(0, 2);
    const remainingTagCount = tags.length - visibleTags.length;
    this.tagFilterList.replaceChildren(
      allTagsButton,
      ...visibleTags.map((tag) => this.createTopTagFilterChip(tag)),
      ...(remainingTagCount > 0
        ? [this.createMoreTagsButton(remainingTagCount)]
        : []),
    );

    if (tags.length === 0) {
      const allFiltersButton = this.createPickerClearButton();
      const emptyMessage = document.createElement("p");
      emptyMessage.className = "tag-filter-empty";
      emptyMessage.textContent = "No tags yet.";
      this.tagFilterPicker.replaceChildren(allFiltersButton, emptyMessage);
    } else {
      this.tagFilterPicker.replaceChildren(
        this.createPickerClearButton(),
        ...tags.map((tag) => this.createPickerTagFilterChip(tag)),
      );
    }

    const noTagOption = document.createElement("option");
    noTagOption.value = "";
    noTagOption.textContent = "No tag";
    this.tagSelect.replaceChildren(
      noTagOption,
      ...tags.map((tag) => {
        const option = document.createElement("option");
        option.value = tag;
        option.textContent = tag;
        return option;
      }),
    );

    this.tagCatalog.replaceChildren();
    if (tags.length === 0) {
      const emptyMessage = document.createElement("p");
      emptyMessage.className = "tag-catalog-empty";
      emptyMessage.textContent = "No tags yet. Create one above.";
      this.tagCatalog.append(emptyMessage);
      return;
    }
    this.tagCatalog.append(
      ...tags.map((tag) => {
        const row = document.createElement("div");
        row.className = "tag-catalog-item";
        const badge = document.createElement("span");
        badge.className = "entry-tag";
        badge.textContent = tag;
        const actions = document.createElement("div");
        actions.className = "tag-catalog-actions";
        const edit = document.createElement("button");
        edit.className = "tag-edit-button";
        edit.type = "button";
        edit.textContent = "Edit";
        edit.setAttribute("aria-label", `Edit tag ${tag}`);
        edit.addEventListener("click", () => this.editTag(tag));
        const remove = document.createElement("button");
        remove.className = "tag-delete-button";
        remove.type = "button";
        remove.textContent = "×";
        remove.title = `Delete ${tag}`;
        remove.setAttribute("aria-label", `Delete tag ${tag}`);
        remove.addEventListener("click", () => void this.deleteTag(tag));
        actions.append(edit, remove);
        row.append(badge, actions);
        return row;
      }),
    );
  }

  private createTopTagFilterChip(tag: string): HTMLButtonElement {
    const button = document.createElement("button");
    const isSelected = [...this.selectedTags].some((selectedTag) =>
      sameTag(selectedTag, tag),
    );
    button.type = "button";
    button.className = "tag-filter-chip";
    button.textContent = tag;
    button.title = tag;
    button.setAttribute("aria-pressed", String(isSelected));
    button.addEventListener("click", () => {
      this.toggleTagFilter(tag);
      this.render();
    });
    return button;
  }

  private createMoreTagsButton(remainingCount: number): HTMLButtonElement {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "tag-filter-chip tag-filter-more";
    button.textContent = `+${remainingCount}`;
    button.setAttribute(
      "aria-label",
      `Choose from ${remainingCount} more tags`,
    );
    button.dataset.openTagPicker = "true";
    return button;
  }

  private createPickerClearButton(): HTMLButtonElement {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "tag-picker-chip";
    button.textContent = "All tags";
    button.setAttribute("aria-pressed", String(this.selectedTags.size === 0));
    button.dataset.clearTagFilters = "true";
    button.addEventListener("click", () => {
      this.selectedTags.clear();
      const scrollTop = this.tagFilterPicker.scrollTop;
      this.render();
      this.tagFilterPicker.scrollTop = scrollTop;
      this.tagFilterPicker
        .querySelector<HTMLButtonElement>("[data-clear-tag-filters]")
        ?.focus();
    });
    return button;
  }

  private createPickerTagFilterChip(tag: string): HTMLButtonElement {
    const button = document.createElement("button");
    const isSelected = [...this.selectedTags].some((selectedTag) =>
      sameTag(selectedTag, tag),
    );
    button.type = "button";
    button.className = "tag-picker-chip";
    button.textContent = `${isSelected ? "✓ " : ""}${tag}`;
    button.title = tag;
    button.dataset.tagName = tag;
    button.setAttribute("aria-pressed", String(isSelected));
    button.addEventListener("click", () => {
      const scrollTop = this.tagFilterPicker.scrollTop;
      this.toggleTagFilter(tag);
      this.render();
      this.tagFilterPicker.scrollTop = scrollTop;
      Array.from(
        this.tagFilterPicker.querySelectorAll<HTMLButtonElement>(
          "[data-tag-name]",
        ),
      )
        .find((option) => option.dataset.tagName === tag)
        ?.focus();
    });
    return button;
  }

  private toggleTagFilter(tag: string): void {
    const selectedTag = [...this.selectedTags].find((current) =>
      sameTag(current, tag),
    );
    if (selectedTag) this.selectedTags.delete(selectedTag);
    else this.selectedTags.add(tag);
  }

  private openForm(entry?: Entry): void {
    this.editingId = entry?.id ?? null;
    getElement<HTMLElement>("#form-title").textContent = entry
      ? "Edit item"
      : "Add an item";
    getElement<HTMLButtonElement>("#save-entry").textContent = entry
      ? "Save changes"
      : "Save item";
    this.nameInput.value = entry?.name ?? "";
    this.valueInput.value = entry?.value ?? "";
    this.tagSelect.value = entry?.tags?.[0] ?? "";
    this.closeVoiceNotes();
    this.tagFilterPanel.hidden = true;
    this.form.hidden = false;
    this.tagPanel.hidden = true;
    this.nameInput.focus();
  }

  private closeForm(): void {
    this.form.hidden = true;
    this.form.reset();
    this.editingId = null;
  }

  private async saveForm(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    const previousListPosition = this.captureEntryListPosition();
    try {
      const tags = await this.tags.register(this.getEnteredTags());
      if (this.editingId)
        await this.entries.update(
          this.editingId,
          this.nameInput.value,
          this.valueInput.value,
          tags,
        );
      else
        await this.entries.add(
          this.nameInput.value,
          this.valueInput.value,
          tags,
        );

      const wasEditing = this.editingId !== null;
      this.closeForm();
      this.render(undefined, previousListPosition);
      this.toast.show(wasEditing ? "Changes saved." : "Item added.");
    } catch (error) {
      this.toast.show(
        error instanceof Error ? error.message : "Could not save this item.",
      );
    }
  }

  private async createTag(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    const previousListPosition = this.captureEntryListPosition();
    try {
      const currentTag = this.editingTagName;
      let toastMessage = "Tag created. You can assign it to an item now.";
      if (currentTag) {
        const renamedTag = await this.tags.rename(
          currentTag,
          this.tagNameInput.value,
        );
        try {
          await this.entries.renameTag(currentTag, renamedTag);
        } catch (error) {
          try {
            await this.tags.rename(renamedTag, currentTag);
          } catch {
            throw new Error(
              "Tag rename could not finish. Reload and check the tag manager.",
            );
          }
          throw error;
        }

        const selectedTag = [...this.selectedTags].find((tag) =>
          sameTag(tag, currentTag),
        );
        if (selectedTag) {
          this.selectedTags.delete(selectedTag);
          this.selectedTags.add(renamedTag);
        }
        toastMessage = `Tag renamed to “${renamedTag}”.`;
      } else {
        await this.tags.create(this.tagNameInput.value);
      }

      this.resetTagForm();
      this.render(undefined, previousListPosition);
      this.tagNameInput.focus();
      this.toast.show(toastMessage);
    } catch (error) {
      this.toast.show(
        error instanceof Error ? error.message : "Could not create this tag.",
      );
    }
  }

  private editTag(tag: string): void {
    this.editingTagName = tag;
    this.tagNameInput.value = tag;
    getElement<HTMLButtonElement>("#save-tag").textContent = "Save";
    getElement<HTMLButtonElement>("#cancel-tag-edit").hidden = false;
    this.tagNameInput.focus();
    this.tagNameInput.select();
  }

  private resetTagForm(): void {
    this.editingTagName = null;
    this.tagCreateForm.reset();
    getElement<HTMLButtonElement>("#save-tag").textContent = "Create";
    getElement<HTMLButtonElement>("#cancel-tag-edit").hidden = true;
  }

  private getEnteredTags(): string[] {
    return this.tagSelect.value ? [this.tagSelect.value] : [];
  }

  private async copyEntry(entry: Entry): Promise<void> {
    try {
      await this.clipboard.copy(entry.value);
      this.toast.show(`Copied ${entry.name}.`);
    } catch {
      this.toast.show("Could not access the clipboard. Try again.");
    }
  }

  private async deleteEntry(entry: Entry): Promise<void> {
    if (!window.confirm(`Delete “${entry.name}”?`)) return;
    const previousListPosition = this.captureEntryListPosition();
    try {
      await this.entries.remove(entry.id);
      this.render(undefined, previousListPosition);
      this.toast.show("Item deleted.");
    } catch {
      this.toast.show("Could not delete this item.");
    }
  }

  private async deleteTag(tag: string): Promise<void> {
    if (
      !window.confirm(
        `Delete the “${tag}” tag? It will be removed from every item that uses it.`,
      )
    )
      return;

    const previousListPosition = this.captureEntryListPosition();
    try {
      await this.entries.removeTag(tag);
      await this.tags.remove(tag);
      for (const selectedTag of this.selectedTags) {
        if (sameTag(selectedTag, tag)) this.selectedTags.delete(selectedTag);
      }
      this.render(undefined, previousListPosition);
      this.toast.show(`Tag “${tag}” deleted.`);
    } catch {
      this.toast.show("Could not delete this tag.");
    }
  }

  private async moveEntry(
    entryId: string,
    targetId: string,
    placement: "before" | "after",
  ): Promise<void> {
    try {
      const previousPositions = this.captureCardPositions();
      const previousListPosition = this.captureEntryListPosition();
      await this.entries.moveRelative(entryId, targetId, placement);
      this.render(previousPositions, previousListPosition);
    } catch {
      this.toast.show("Could not change the item order.");
    }
  }

  private getDropTarget(target: EventTarget | null): HTMLElement | null {
    return target instanceof Element
      ? target.closest<HTMLElement>(".entry-card")
      : null;
  }

  private getDropPlacement(
    event: DragEvent,
    card: HTMLElement,
  ): "before" | "after" {
    const bounds = card.getBoundingClientRect();
    return event.clientY < bounds.top + bounds.height / 2 ? "before" : "after";
  }

  private clearDropIndicators(): void {
    this.entryList
      .querySelectorAll(".drop-before, .drop-after")
      .forEach((card) => card.classList.remove("drop-before", "drop-after"));
  }

  private clearDragState(): void {
    this.draggedEntryId = null;
    this.dragPointerY = null;
    if (this.autoScrollFrame !== null)
      window.cancelAnimationFrame(this.autoScrollFrame);
    this.autoScrollFrame = null;
    this.previousScrollFrameTime = 0;
    this.entryList
      .querySelectorAll(".is-dragging")
      .forEach((card) => card.classList.remove("is-dragging"));
    this.clearDropIndicators();
  }

  private setDragPreview(event: DragEvent, card: HTMLElement): void {
    if (!event.dataTransfer) return;

    const bounds = card.getBoundingClientRect();
    const preview = card.cloneNode(true) as HTMLElement;
    preview.classList.remove("is-dragging", "drop-before", "drop-after");
    preview.classList.add("drag-preview-image");
    Object.assign(preview.style, {
      position: "fixed",
      left: "-10000px",
      top: "-10000px",
      width: `${bounds.width}px`,
      pointerEvents: "none",
    });
    document.body.append(preview);
    event.dataTransfer.setDragImage(
      preview,
      Math.max(0, Math.min(event.clientX - bounds.left, bounds.width)),
      Math.max(0, Math.min(event.clientY - bounds.top, bounds.height)),
    );
    window.setTimeout(() => preview.remove(), 0);
  }

  private startAutoScroll(): void {
    if (this.autoScrollFrame !== null) return;
    this.previousScrollFrameTime = 0;
    this.autoScrollFrame = window.requestAnimationFrame((time) =>
      this.autoScroll(time),
    );
  }

  private autoScroll(time: number): void {
    this.autoScrollFrame = null;
    if (!this.draggedEntryId || this.dragPointerY === null) return;

    const bounds = this.entryList.getBoundingClientRect();
    const edgeZone = 64;
    let direction = 0;
    let intensity = 0;
    if (this.dragPointerY < bounds.top + edgeZone) {
      direction = -1;
      intensity = Math.min(
        1,
        (bounds.top + edgeZone - this.dragPointerY) / edgeZone,
      );
    } else if (this.dragPointerY > bounds.bottom - edgeZone) {
      direction = 1;
      intensity = Math.min(
        1,
        (this.dragPointerY - (bounds.bottom - edgeZone)) / edgeZone,
      );
    }

    if (direction !== 0) {
      const elapsed = this.previousScrollFrameTime
        ? Math.min(32, time - this.previousScrollFrameTime)
        : 16;
      const pixelsPerFrame = (3 + intensity * 15) * (elapsed / 16);
      const previousScrollTop = this.entryList.scrollTop;
      this.entryList.scrollTop += direction * pixelsPerFrame;
      if (this.entryList.scrollTop === previousScrollTop) return;
    } else {
      this.previousScrollFrameTime = 0;
      return;
    }

    this.previousScrollFrameTime = time;
    this.autoScrollFrame = window.requestAnimationFrame((nextTime) =>
      this.autoScroll(nextTime),
    );
  }

  private captureCardPositions(): Map<string, { left: number; top: number }> {
    return new Map(
      Array.from(
        this.entryList.querySelectorAll<HTMLElement>(".entry-card"),
        (card) => [
          card.dataset.entryId ?? "",
          {
            left: card.getBoundingClientRect().left,
            top: card.getBoundingClientRect().top,
          },
        ],
      ),
    );
  }

  private animateCardPositions(
    previousPositions: ReadonlyMap<string, { left: number; top: number }>,
  ): void {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    for (const card of this.entryList.querySelectorAll<HTMLElement>(
      ".entry-card",
    )) {
      const previous = previousPositions.get(card.dataset.entryId ?? "");
      if (!previous) continue;

      const current = card.getBoundingClientRect();
      const x = previous.left - current.left;
      const y = previous.top - current.top;
      if (x === 0 && y === 0) continue;

      card.animate(
        [
          { transform: `translate(${x}px, ${y}px)` },
          { transform: "translate(0, 0)" },
        ],
        { duration: 240, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" },
      );
    }
  }

  private exportBackup(): void {
    try {
      const blob = new Blob(
        [this.backups.serialize(this.entries.all, this.tags.all)],
        { type: "application/json" },
      );
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "quick-copy-vault-backup.json";
      link.hidden = true;
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
      this.toast.show("Backup downloaded.");
    } catch {
      this.toast.show("Could not download the backup file.");
    }
  }

  private async importBackup(event: Event): Promise<void> {
    const input = event.currentTarget;
    if (!(input instanceof HTMLInputElement)) return;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;

    const previousListPosition = this.captureEntryListPosition();
    try {
      const backup = this.backups.parse(await file.text());
      await this.tags.register([
        ...backup.tags,
        ...backup.entries.flatMap((entry) => entry.tags ?? []),
      ]);
      const count = await this.entries.import(backup.entries);
      this.render(undefined, previousListPosition);
      this.toast.show(`${count} ${count === 1 ? "item" : "items"} restored.`);
    } catch (error) {
      this.toast.show(
        error instanceof Error
          ? error.message
          : "That backup file could not be read.",
      );
    }
  }

  private handleDocumentKeydown(event: KeyboardEvent): void {
    const target = event.target;
    const isTextInput =
      target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement;
    if (event.key === "/" && !isTextInput) {
      event.preventDefault();
      this.searchInput.focus();
    }

    if (event.key === "Escape") {
      this.closeTopActionsMenu();
      closeActionMenus(this.entryList);
      this.tagPanel.hidden = true;
      this.resetTagForm();
      this.tagFilterPanel.hidden = true;
      if (!this.voiceNotesPanel.hidden) this.closeVoiceNotes();
      if (!this.form.hidden) this.closeForm();
    }
  }
}

function sameTag(first: string, second: string): boolean {
  return first.toLocaleLowerCase() === second.toLocaleLowerCase();
}
