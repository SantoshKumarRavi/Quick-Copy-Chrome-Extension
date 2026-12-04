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

  async add(name: string, value: string): Promise<void> {
    const content = normalizeEntryContent(name, value);
    if (!content) throw new Error("Enter both a name and a value.");

    await this.replace([createEntry(content), ...this.entries]);
  }

  async update(id: string, name: string, value: string): Promise<void> {
    const content = normalizeEntryContent(name, value);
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

  /** Move a frequently used item to the top of the saved order. */
  async moveToTop(id: string): Promise<void> {
    const index = this.entries.findIndex((entry) => entry.id === id);
    if (index < 0) throw new Error("That item no longer exists.");
    if (index === 0) return;

    const next = [...this.entries];
    const [entry] = next.splice(index, 1);
    next.unshift(entry);
    await this.replace(next);
  }

  async import(contents: readonly EntryContent[]): Promise<number> {
    const knownValues = new Set(this.entries.map(identityFor));
    const additions: Entry[] = [];

    for (const content of contents) {
      const normalized = normalizeEntryContent(content.name, content.value);
      if (!normalized) continue;

      const key = identityFor(normalized);
      if (knownValues.has(key)) continue;
      knownValues.add(key);
      additions.push(createEntry(normalized));
    }

    if (additions.length > 0)
      await this.replace([...additions, ...this.entries]);
    return additions.length;
  }

  private async replace(next: Entry[]): Promise<void> {
    await this.repository.save(next);
    this.entries = next;
  }
}

function identityFor(entry: EntryContent): string {
  return `${entry.name.toLocaleLowerCase()}\u0000${entry.value}`;
}
