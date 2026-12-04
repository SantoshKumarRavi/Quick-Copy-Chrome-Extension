export const MAX_NAME_LENGTH = 80;
export const MAX_VALUE_LENGTH = 12_000;
export const MAX_IMPORT_ENTRIES = 5_000;
export const MAX_TAG_LENGTH = 40;
export const MAX_TAGS_PER_ENTRY = 12;
export const MAX_TAG_COUNT = 500;

export interface EntryContent {
  readonly name: string;
  readonly value: string;
  readonly tags?: readonly string[];
}

export interface Entry extends EntryContent {
  readonly id: string;
  readonly createdAt?: number;
  readonly updatedAt?: number;
}

export function isEntry(value: unknown): value is Entry {
  if (typeof value !== "object" || value === null) return false;

  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.id === "string" &&
    typeof candidate.name === "string" &&
    typeof candidate.value === "string" &&
    (candidate.tags === undefined ||
      (Array.isArray(candidate.tags) &&
        candidate.tags.every((tag) => typeof tag === "string")))
  );
}

export function normalizeTags(tags: readonly string[]): string[] {
  const uniqueTags = new Map<string, string>();
  for (const tag of tags) {
    const normalized = normalizeTagName(tag);
    if (!normalized) continue;
    const key = normalized.toLocaleLowerCase();
    if (!uniqueTags.has(key)) uniqueTags.set(key, normalized);
  }
  return [...uniqueTags.values()].slice(0, MAX_TAGS_PER_ENTRY);
}

export function normalizeTagName(tag: string): string | null {
  const normalized = tag.trim().slice(0, MAX_TAG_LENGTH);
  return normalized || null;
}

export function normalizeEntryContent(
  name: string,
  value: string,
  tags: readonly string[] = [],
): EntryContent | null {
  const normalizedName = name.trim().slice(0, MAX_NAME_LENGTH);
  const normalizedValue = value.trim().slice(0, MAX_VALUE_LENGTH);
  if (!normalizedName || !normalizedValue) return null;

  const normalizedTags = normalizeTags(tags);
  return {
    name: normalizedName,
    value: normalizedValue,
    ...(normalizedTags.length > 0 ? { tags: normalizedTags } : {}),
  };
}

export function createEntry(content: EntryContent, now = Date.now()): Entry {
  return {
    id: crypto.randomUUID(),
    ...content,
    createdAt: now,
  };
}
