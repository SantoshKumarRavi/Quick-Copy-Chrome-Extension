import type { Entry } from "../domain/Entry.js";
import { BackupService } from "../services/BackupService.js";
import { ClipboardService } from "../services/ClipboardService.js";
import { EntryService } from "../services/EntryService.js";
import { SearchService } from "../services/SearchService.js";
import { ThemeService, type Theme } from "../services/ThemeService.js";
import { VoiceSearchService } from "../services/VoiceSearchService.js";
import { closeActionMenus, createEntryCard } from "./EntryCard.js";
import { getElement, Toast } from "./dom.js";

export class AppController {
  private readonly form = getElement<HTMLFormElement>("#entry-form");
  private readonly nameInput = getElement<HTMLInputElement>("#entry-name");
  private readonly valueInput = getElement<HTMLTextAreaElement>("#entry-value");
  private readonly searchInput = getElement<HTMLInputElement>("#search");
  private readonly entryList = getElement<HTMLElement>("#entry-list");
  private readonly emptyState = getElement<HTMLElement>("#empty-state");
  private readonly emptyTitle = getElement<HTMLElement>("#empty-title");
  private readonly emptyCopy = getElement<HTMLElement>("#empty-copy");
  private readonly emptyAddButton = getElement<HTMLButtonElement>("#empty-add");
  private readonly countLabel = getElement<HTMLElement>("#entry-count");
  private readonly backupPanel = getElement<HTMLElement>("#backup-panel");
  private readonly importFile = getElement<HTMLInputElement>("#import-file");
  private readonly voiceButton = getElement<HTMLButtonElement>("#voice-search");
  private readonly themeButton = getElement<HTMLButtonElement>("#theme-toggle");
  private readonly toast = new Toast(getElement<HTMLElement>("#toast"));
  private readonly voiceSearch: VoiceSearchService;
  private readonly theme: ThemeService;
  private editingId: string | null = null;
  private voiceBaseQuery = "";
  private draggedEntryId: string | null = null;

  constructor(
    private readonly entries: EntryService,
    private readonly search: SearchService,
    private readonly clipboard: ClipboardService,
    private readonly backups: BackupService,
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
        getElement<HTMLElement>("#voice-status").textContent = status;
      },
      onListeningChange: (isListening) => {
        this.voiceButton.classList.toggle("is-listening", isListening);
        this.voiceButton.setAttribute("aria-pressed", String(isListening));
        this.voiceButton.title = isListening
          ? "Stop voice search"
          : "Search by voice on this device";
      },
      onPreparingChange: (isPreparing) => {
        this.voiceButton.disabled = isPreparing;
      },
      onError: (message) => this.toast.show(message),
    });
  }

  async start(): Promise<void> {
    this.attachEventHandlers();
    try {
      await Promise.all([this.entries.initialize(), this.theme.initialize()]);
      this.render();
    } catch {
      this.toast.show("Could not load your saved items.");
    }
  }

  private attachEventHandlers(): void {
    this.themeButton.addEventListener("click", () => {
      void this.theme
        .toggle()
        .catch(() => this.toast.show("Could not save your theme preference."));
    });
    getElement<HTMLButtonElement>("#add-toggle").addEventListener(
      "click",
      () => {
        if (this.form.hidden) this.openForm();
        else this.closeForm();
      },
    );
    this.emptyAddButton.addEventListener("click", () => this.openForm());
    getElement<HTMLButtonElement>("#cancel-edit").addEventListener(
      "click",
      () => this.closeForm(),
    );
    this.form.addEventListener("submit", (event) => void this.saveForm(event));
    this.searchInput.addEventListener("input", () => this.render());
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

    getElement<HTMLButtonElement>("#manage-data").addEventListener(
      "click",
      () => {
        this.backupPanel.hidden = !this.backupPanel.hidden;
        this.form.hidden = true;
      },
    );
    getElement<HTMLButtonElement>("#close-backup").addEventListener(
      "click",
      () => {
        this.backupPanel.hidden = true;
      },
    );
    getElement<HTMLButtonElement>("#export-data").addEventListener(
      "click",
      () => this.exportBackup(),
    );
    getElement<HTMLButtonElement>("#import-trigger").addEventListener(
      "click",
      () => this.importFile.click(),
    );
    this.importFile.addEventListener(
      "change",
      (event) => void this.importBackup(event),
    );

    this.entryList.addEventListener("dragstart", (event) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const handle = target.closest<HTMLElement>(".entry-drag-handle");
      const card = handle?.closest<HTMLElement>(".entry-card");
      const entryId = card?.dataset.entryId;
      if (!handle || !card || !entryId) return;

      this.draggedEntryId = entryId;
      event.dataTransfer?.setData("text/plain", entryId);
      if (event.dataTransfer) event.dataTransfer.effectAllowed = "move";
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
      void this.moveEntry(this.draggedEntryId, entryId, placement);
      this.clearDragState();
    });
    this.entryList.addEventListener("dragend", () => this.clearDragState());

    document.addEventListener("keydown", (event) =>
      this.handleDocumentKeydown(event),
    );
    document.addEventListener("click", (event) => {
      const target = event.target;
      if (!(target instanceof Element) || !target.closest(".entry-menu-wrap")) {
        closeActionMenus(this.entryList);
      }
    });
  }

  private updateThemeButton(theme: Theme): void {
    const isDark = theme === "dark";
    const nextTheme = isDark ? "light" : "dark";
    this.themeButton.textContent = isDark ? "☀ Light" : "☾ Dark";
    this.themeButton.setAttribute("aria-pressed", String(isDark));
    this.themeButton.setAttribute("aria-label", `Switch to ${nextTheme} mode`);
    this.themeButton.title = `Switch to ${nextTheme} mode`;
  }

  private render(): void {
    const allEntries = this.entries.all;
    const matchingEntries = this.search.filter(
      allEntries,
      this.searchInput.value,
    );
    this.countLabel.textContent = `${allEntries.length} ${allEntries.length === 1 ? "item" : "items"}`;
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
    this.form.hidden = false;
    this.backupPanel.hidden = true;
    this.nameInput.focus();
  }

  private closeForm(): void {
    this.form.hidden = true;
    this.form.reset();
    this.editingId = null;
  }

  private async saveForm(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    try {
      if (this.editingId)
        await this.entries.update(
          this.editingId,
          this.nameInput.value,
          this.valueInput.value,
        );
      else await this.entries.add(this.nameInput.value, this.valueInput.value);

      const wasEditing = this.editingId !== null;
      this.closeForm();
      this.render();
      this.toast.show(wasEditing ? "Changes saved." : "Item added.");
    } catch (error) {
      this.toast.show(
        error instanceof Error ? error.message : "Could not save this item.",
      );
    }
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
    try {
      await this.entries.remove(entry.id);
      this.render();
      this.toast.show("Item deleted.");
    } catch {
      this.toast.show("Could not delete this item.");
    }
  }

  private async moveEntry(
    entryId: string,
    targetId: string,
    placement: "before" | "after",
  ): Promise<void> {
    try {
      await this.entries.moveRelative(entryId, targetId, placement);
      this.render();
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
    this.entryList
      .querySelectorAll(".is-dragging")
      .forEach((card) => card.classList.remove("is-dragging"));
    this.clearDropIndicators();
  }

  private exportBackup(): void {
    const blob = new Blob([this.backups.serialize(this.entries.all)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "quick-copy-vault-backup.json";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
    this.toast.show("Backup downloaded.");
  }

  private async importBackup(event: Event): Promise<void> {
    const input = event.currentTarget;
    if (!(input instanceof HTMLInputElement)) return;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;

    try {
      const imported = this.backups.parse(await file.text());
      const count = await this.entries.import(imported);
      this.render();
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
      closeActionMenus(this.entryList);
      this.backupPanel.hidden = true;
      if (!this.form.hidden) this.closeForm();
    }
  }
}
