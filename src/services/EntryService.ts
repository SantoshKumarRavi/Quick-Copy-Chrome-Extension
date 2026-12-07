import {
  createEntry,
  normalizeEntryContent,
  type Entry,
  type EntryContent,
} from "../domain/Entry.js";
import type { EntryRepository } from "../repositories/EntryRepository.js";

export class EntryService {
  private entries: Entry[] = [];

  constructor(private readonly repository: EntryRepository) {}

  get all(): readonly Entry[] {
    return this.entries;
  }

  async initialize(): Promise<void> {
    this.entries = await this.repository.load();
  }

  async add(
    name: string,
    value: string,
    tags: readonly string[] = [],
    limit = Infinity,
  ): Promise<void> {
    const content = normalizeEntryContent(name, value, tags);
    if (!content) throw new Error("Enter both a name and a value.");

    this.checkCapacity(1, limit);
    await this.replace([createEntry(content), ...this.entries]);
  }

  async update(
    id: string,
    name: string,
    value: string,
    tags?: readonly string[],
  ): Promise<void> {
    const existingEntry = this.entries.find((entry) => entry.id === id);
    const content = normalizeEntryContent(
      name,
      value,
      tags ?? existingEntry?.tags ?? [],
    );
    if (!content) throw new Error("Enter both a name and a value.");

    const next = this.entries.map((entry) =>
      entry.id === id ? { ...entry, ...content, updatedAt: Date.now() } : entry,
    );
    if (next.every((entry) => entry.id !== id))
      throw new Error("That item no longer exists.");
    await this.replace(next);
  }

  async remove(id: string): Promise<void> {
    await this.replace(this.entries.filter((entry) => entry.id !== id));
  }

  async removeTag(tag: string): Promise<void> {
    const normalizedTag = tag.toLocaleLowerCase();
    const next = this.entries.map((entry) => {
      const tags = entry.tags ?? [];
      if (
        !tags.some((entryTag) => entryTag.toLocaleLowerCase() === normalizedTag)
      )
        return entry;

      return {
        ...entry,
        tags: tags.filter(
          (entryTag) => entryTag.toLocaleLowerCase() !== normalizedTag,
        ),
        updatedAt: Date.now(),
      };
    });
    if (next.some((entry, index) => entry !== this.entries[index]))
      await this.replace(next);
  }

  async renameTag(currentName: string, nextName: string): Promise<void> {
    const currentTag = currentName.toLocaleLowerCase();
    let changed = false;
    const next = this.entries.map((entry) => {
      const tags = entry.tags ?? [];
      if (!tags.some((tag) => tag.toLocaleLowerCase() === currentTag))
        return entry;

      changed = true;
      return {
        ...entry,
        tags: tags.map((tag) =>
          tag.toLocaleLowerCase() === currentTag ? nextName : tag,
        ),
        updatedAt: Date.now(),
      };
    });
    if (changed) await this.replace(next);
  }

  /** Reposition an entry immediately before or after another saved entry. */
  async moveRelative(
    id: string,
    targetId: string,
    placement: "before" | "after",
  ): Promise<void> {
    const sourceIndex = this.entries.findIndex((entry) => entry.id === id);
    if (sourceIndex < 0) throw new Error("That item no longer exists.");
    if (id === targetId) return;

    const next = [...this.entries];
    const [movingEntry] = next.splice(sourceIndex, 1);
    const targetIndex = next.findIndex((entry) => entry.id === targetId);
    if (targetIndex < 0) throw new Error("The target item no longer exists.");

    next.splice(targetIndex + (placement === "after" ? 1 : 0), 0, movingEntry);
    await this.replace(next);
  }

  checkImportCapacity(contents: readonly EntryContent[], limit: number): void {
    this.checkCapacity(this.getImportAdditions(contents).length, limit);
  }

  async import(contents: readonly EntryContent[], limit = Infinity): Promise<number> {
    const additions = this.getImportAdditions(contents);
    this.checkCapacity(additions.length, limit);
    if (additions.length > 0)
      await this.replace([...additions.map((content) => createEntry(content)), ...this.entries]);
    return additions.length;
  }

  private checkCapacity(additions: number, limit: number): void {
    if (additions > 0 && this.entries.length + additions > limit)
      throw new Error(`The free plan allows ${limit} saved items. Free up space or activate a lifetime license.`);
  }

  private getImportAdditions(contents: readonly EntryContent[]): EntryContent[] {
    const knownValues = new Set(this.entries.map(identityFor));
    const additions: EntryContent[] = [];

    for (const content of contents) {
      const normalized = normalizeEntryContent(
        content.name,
        content.value,
        content.tags,
      );
      if (!normalized) continue;

      const key = identityFor(normalized);
      if (knownValues.has(key)) continue;
      knownValues.add(key);
      additions.push(normalized);
    }

    return additions;
  }

  private async replace(next: Entry[]): Promise<void> {
    await this.repository.save(next);
    this.entries = next;
  }
}

function identityFor(entry: EntryContent): string {
  return `${entry.name.toLocaleLowerCase()}\u0000${entry.value}`;
}
