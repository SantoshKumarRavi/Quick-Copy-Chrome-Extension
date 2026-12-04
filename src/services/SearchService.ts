import type { Entry } from "../domain/Entry.js";

export class SearchService {
  filter(
    entries: readonly Entry[],
    query: string,
    selectedTags: readonly string[] = [],
  ): Entry[] {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    const normalizedTags = new Set(
      selectedTags.map((tag) => tag.trim().toLocaleLowerCase()),
    );

    return entries.filter(({ name, value, tags = [] }) => {
      const hasTag =
        normalizedTags.size === 0 ||
        tags.some((entryTag) =>
          normalizedTags.has(entryTag.toLocaleLowerCase()),
        );
      const matchesQuery =
        !normalizedQuery ||
        `${name}\n${value}\n${tags.join(" ")}`
          .toLocaleLowerCase()
          .includes(normalizedQuery);
      return hasTag && matchesQuery;
    });
  }

  appendVoiceTranscript(currentQuery: string, transcript: string): string {
    return [currentQuery.trim(), transcript.trim()].filter(Boolean).join(" ");
  }
}
