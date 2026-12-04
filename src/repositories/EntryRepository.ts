import { isEntry, type Entry } from "../domain/Entry.js";

/** Persistence boundary so entry behavior is independent from Chrome storage. */
export interface EntryRepository {
  load(): Promise<Entry[]>;
  save(entries: readonly Entry[]): Promise<void>;
}

const STORAGE_KEY = "quickCopyEntries";

export class ChromeEntryRepository implements EntryRepository {
  async load(): Promise<Entry[]> {
    const stored = await chrome.storage.local.get(STORAGE_KEY);
    const value: unknown = stored[STORAGE_KEY];
    if (!Array.isArray(value)) return [];

    return value.filter(isEntry);
  }

  async save(entries: readonly Entry[]): Promise<void> {
    await chrome.storage.local.set({ [STORAGE_KEY]: [...entries] });
  }
}
