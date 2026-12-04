import {
  MAX_IMPORT_ENTRIES,
  MAX_TAG_COUNT,
  normalizeTagName,
  normalizeEntryContent,
  type Entry,
  type EntryContent,
} from "../domain/Entry.js";

interface BackupFile {
  readonly format: "quick-copy-vault";
  readonly version: 1;
  readonly entries: readonly Entry[];
  readonly tags: readonly string[];
}

export interface ParsedBackup {
  readonly entries: EntryContent[];
  readonly tags: string[];
}

export class BackupService {
  serialize(entries: readonly Entry[], tags: readonly string[] = []): string {
    const backup: BackupFile = {
      format: "quick-copy-vault",
      version: 1,
      entries,
      tags,
    };
    return JSON.stringify(backup, null, 2);
  }

  parse(json: string): ParsedBackup {
    const parsed: unknown = JSON.parse(json);
    const values = Array.isArray(parsed)
      ? parsed
      : this.isRecord(parsed) && Array.isArray(parsed.entries)
        ? parsed.entries
        : null;

    if (!values || values.length > MAX_IMPORT_ENTRIES) {
      throw new Error(
        "The backup does not contain a supported list of entries.",
      );
    }

    const rawTags =
      this.isRecord(parsed) && parsed.tags !== undefined ? parsed.tags : [];
    if (
      !Array.isArray(rawTags) ||
      !rawTags.every((tag) => typeof tag === "string")
    ) {
      throw new Error("The backup contains invalid tags.");
    }
    const tags = new Map<string, string>();
    for (const rawTag of rawTags) {
      const tag = normalizeTagName(rawTag);
      if (tag && !tags.has(tag.toLocaleLowerCase()))
        tags.set(tag.toLocaleLowerCase(), tag);
    }

    const entries = values.map((value) => {
      if (
        !this.isRecord(value) ||
        typeof value.name !== "string" ||
        typeof value.value !== "string"
      ) {
        throw new Error("The backup contains an invalid item.");
      }

      if (
        value.tags !== undefined &&
        (!Array.isArray(value.tags) ||
          !value.tags.every((tag) => typeof tag === "string"))
      ) {
        throw new Error("The backup contains invalid tags.");
      }

      const content = normalizeEntryContent(
        value.name,
        value.value,
        (value.tags as string[] | undefined) ?? [],
      );
      if (!content) throw new Error("The backup contains an empty item.");
      return content;
    });
    return { entries, tags: [...tags.values()].slice(0, MAX_TAG_COUNT) };
  }

  private isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null;
  }
}
