import {
  MAX_IMPORT_ENTRIES,
  normalizeEntryContent,
  type Entry,
  type EntryContent,
} from "../domain/Entry.js";

interface BackupFile {
  readonly format: "quick-copy-vault";
  readonly version: 1;
  readonly entries: readonly Entry[];
}

export class BackupService {
  serialize(entries: readonly Entry[]): string {
    const backup: BackupFile = {
      format: "quick-copy-vault",
      version: 1,
      entries,
    };
    return JSON.stringify(backup, null, 2);
  }

  parse(json: string): EntryContent[] {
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

    return values.map((value) => {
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
  }

  private isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null;
  }
}
