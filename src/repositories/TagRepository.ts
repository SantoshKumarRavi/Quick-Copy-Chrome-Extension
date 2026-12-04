/** Persistence boundary for the local tag catalog. */
export interface TagRepository {
  load(): Promise<string[]>;
  save(tags: readonly string[]): Promise<void>;
}

const STORAGE_KEY = "quickCopyTags";

export class ChromeTagRepository implements TagRepository {
  async load(): Promise<string[]> {
    const stored = await chrome.storage.local.get(STORAGE_KEY);
    const value: unknown = stored[STORAGE_KEY];
    return Array.isArray(value)
      ? value.filter((tag): tag is string => typeof tag === "string")
      : [];
  }

  async save(tags: readonly string[]): Promise<void> {
    await chrome.storage.local.set({ [STORAGE_KEY]: [...tags] });
  }
}
