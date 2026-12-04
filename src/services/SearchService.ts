import type { Entry } from "../domain/Entry.js";

export class SearchService {
  filter(entries: readonly Entry[], query: string, tag = ""): Entry[] {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    const normalizedTag = tag.trim().toLocaleLowerCase();

    return entries.filter(({ name, value, tags = [] }) => {
      const hasTag =
        !normalizedTag ||
        tags.some((entryTag) => entryTag.toLocaleLowerCase() === normalizedTag);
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
