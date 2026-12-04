export const MAX_NAME_LENGTH = 80;
export const MAX_VALUE_LENGTH = 12_000;
export const MAX_IMPORT_ENTRIES = 5_000;

export interface EntryContent {
  readonly name: string;
  readonly value: string;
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
    typeof candidate.value === "string"
  );
}

export function normalizeEntryContent(
  name: string,
  value: string,
): EntryContent | null {
  const normalizedName = name.trim().slice(0, MAX_NAME_LENGTH);
  const normalizedValue = value.trim().slice(0, MAX_VALUE_LENGTH);
  if (!normalizedName || !normalizedValue) return null;

  return { name: normalizedName, value: normalizedValue };
}

export function createEntry(content: EntryContent, now = Date.now()): Entry {
  return {
    id: crypto.randomUUID(),
    name: content.name,
    value: content.value,
    createdAt: now,
  };
}
