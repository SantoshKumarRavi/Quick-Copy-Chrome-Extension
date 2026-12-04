import type { Entry } from "../domain/Entry.js";

export class SearchService {
  filter(entries: readonly Entry[], query: string): Entry[] {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    if (!normalizedQuery) return [...entries];

    return entries.filter(({ name, value }) =>
      `${name}\n${value}`.toLocaleLowerCase().includes(normalizedQuery),
    );
  }
}
