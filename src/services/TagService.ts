import {
  MAX_TAG_COUNT,
  normalizeTagName,
  normalizeTags,
  type Entry,
} from "../domain/Entry.js";
import type { TagRepository } from "../repositories/TagRepository.js";

/** Manages user-created tags independently from the entries that use them. */
export class TagService {
  private tags: string[] = [];

  constructor(private readonly repository: TagRepository) {}

  get all(): readonly string[] {
    return this.tags;
  }

  async initialize(entries: readonly Entry[]): Promise<void> {
    const storedTags = await this.repository.load();
    this.tags = uniqueTagList([
      ...storedTags,
      ...entries.flatMap((entry) => entry.tags ?? []),
    ]);
    await this.repository.save(this.tags);
  }

  async create(name: string): Promise<string> {
    const tag = normalizeTagName(name);
    if (!tag) throw new Error("Enter a tag name.");
    if (this.tags.some((current) => sameTag(current, tag)))
      throw new Error("That tag already exists.");
    if (this.tags.length >= MAX_TAG_COUNT)
      throw new Error("The tag limit has been reached.");

    await this.replace([...this.tags, tag]);
    return tag;
  }

  async rename(currentName: string, nextName: string): Promise<string> {
    const currentTag = this.tags.find((tag) => sameTag(tag, currentName));
    if (!currentTag) throw new Error("That tag no longer exists.");

    const renamedTag = normalizeTagName(nextName);
    if (!renamedTag) throw new Error("Enter a tag name.");
    if (
      this.tags.some(
        (tag) => !sameTag(tag, currentTag) && sameTag(tag, renamedTag),
      )
    ) {
      throw new Error("A tag with that name already exists.");
    }
    if (currentTag === renamedTag) return currentTag;

    await this.replace(
      this.tags.map((tag) => (sameTag(tag, currentTag) ? renamedTag : tag)),
    );
    return renamedTag;
  }

  async remove(name: string): Promise<void> {
    const next = this.tags.filter((tag) => !sameTag(tag, name));
    if (next.length !== this.tags.length) await this.replace(next);
  }

  /** Register free-typed tags and return their canonical saved names. */
  async register(names: readonly string[]): Promise<string[]> {
    const requested = names
      .map(normalizeTagName)
      .filter((tag): tag is string => tag !== null);
    const known = new Map(
      this.tags.map((tag) => [tag.toLocaleLowerCase(), tag]),
    );
    const canonical = requested.map((tag) => {
      const key = tag.toLocaleLowerCase();
      const existing = known.get(key);
      if (existing) return existing;
      known.set(key, tag);
      return tag;
    });
    const next = [...known.values()];
    if (next.length > MAX_TAG_COUNT)
      throw new Error("The tag limit has been reached.");
    if (next.length !== this.tags.length) await this.replace(next);
    return normalizeTags(canonical);
  }

  private async replace(next: string[]): Promise<void> {
    await this.repository.save(next);
    this.tags = next;
  }
}

function uniqueTagList(tags: readonly string[]): string[] {
  const unique = new Map<string, string>();
  for (const tag of tags) {
    const normalized = normalizeTagName(tag);
    if (!normalized) continue;
    const key = normalized.toLocaleLowerCase();
    if (!unique.has(key)) unique.set(key, normalized);
  }
  return [...unique.values()].slice(0, MAX_TAG_COUNT);
}

function sameTag(first: string, second: string): boolean {
  return first.toLocaleLowerCase() === second.toLocaleLowerCase();
}
