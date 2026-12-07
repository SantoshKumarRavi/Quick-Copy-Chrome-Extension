import type { Entry } from "../domain/Entry.js";

export class SearchService {
  rankByTerms(
    entries: readonly Entry[],
    terms: readonly string[],
    selectedTags: readonly string[] = [],
  ): Entry[] {
    const hints = prepareHints(terms);
    if (!hints.length) return [];
    return this.filter(entries, "", selectedTags)
      .map((entry, index) => {
        const fields = prepareEntry(entry);
        const score = hints.reduce(
          (total, hint) => total + scoreHint(fields, hint),
          0,
        );
        return { entry, index, score };
      })
      .filter(({ score }) => score > 0)
      .sort((a, b) => b.score - a.score || a.index - b.index)
      .map(({ entry }) => entry);
  }

  rankByFormOrder(
    entries: readonly Entry[],
    formFields: readonly (readonly string[])[],
    selectedTags: readonly string[] = [],
  ): Entry[] {
    const fieldHints = formFields.map(prepareHints);
    return this.filter(entries, "", selectedTags)
      .map((entry, index) => {
        const fields = prepareEntry(entry);
        let bestScore = 0;
        let bestField = 0;
        fieldHints.forEach((hints, field) => {
          const score = hints.reduce(
            (best, hint) => Math.max(best, scoreHint(fields, hint)),
            0,
          );
          if (score > bestScore) {
            bestScore = score;
            bestField = field;
          }
        });
        return { entry, index, bestField, bestScore };
      })
      .filter(({ bestScore }) => bestScore > 0)
      .sort(
        (a, b) =>
          a.bestField - b.bestField ||
          b.bestScore - a.bestScore ||
          a.index - b.index,
      )
      .map(({ entry }) => entry);
  }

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

function prepareEntry(entry: Entry) {
  return {
    name: normalizeSearchText(entry.name),
    value: normalizeSearchText(entry.value),
    tags: (entry.tags ?? []).map(normalizeSearchText),
  };
}

function prepareHints(terms: readonly string[]) {
  return [...new Set(terms.map(normalizeSearchText).filter(Boolean))].map(
    (text) => ({
      text,
      aliases: getHintAliases(text).filter((alias) => alias !== text),
      tokens: [...new Set(text.split(" "))].filter(
        (token) => token.length >= 3 && !STOP_WORDS.has(token),
      ),
    }),
  );
}

function scoreHint(
  { name, value, tags }: ReturnType<typeof prepareEntry>,
  { text, aliases, tokens }: ReturnType<typeof prepareHints>[number],
): number {
  if (name === text) return 20;
  if (containsPhrase(name, text)) return 16;
  if (aliases.includes(name)) return 14;
  if (aliases.some((alias) => containsPhrase(name, alias))) return 11;

  const phrases = [text, ...aliases];
  const valueScore = phrases.some((phrase) => containsPhrase(value, phrase))
    ? 3
    : 0;
  const tagScore = tags.some((tag) =>
    phrases.some((phrase) => containsPhrase(tag, phrase)),
  )
    ? 2
    : 0;
  const tokenScore = tokens.reduce(
    (score, token) =>
      score +
      (containsPhrase(name, token) ? 3 : containsPhrase(value, token) ? 1 : 0),
    0,
  );
  return Math.max(valueScore, tagScore, Math.min(tokenScore, 10));
}

const STOP_WORDS = new Set([
  "please",
  "enter",
  "required",
  "field",
  "input",
  "your",
  "about",
  "what",
  "this",
  "that",
  "from",
  "with",
  "profile",
  "select",
  "choose",
]);

const HINT_ALIASES: ReadonlyArray<readonly [string, readonly string[]]> = [
  ["name", ["full name", "your name"]],
  ["first name", ["given name", "forename"]],
  ["last name", ["family name", "surname"]],
  ["email", ["email address", "e-mail", "e-mail address"]],
  ["phone", ["phone number", "telephone", "mobile number", "mobile"]],
  ["website", ["web site", "url", "portfolio", "personal website"]],
  ["linkedin", ["linkedin profile", "linkedin url"]],
  ["address", ["street address", "mailing address"]],
];

function normalizeSearchText(value: string): string {
  return value
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function getHintAliases(hint: string): string[] {
  const aliases = new Set([hint]);
  for (const [key, values] of HINT_ALIASES) {
    if (hint === key || values.includes(hint)) {
      aliases.add(key);
      for (const value of values) aliases.add(value);
    }
  }
  return [...aliases];
}

function containsPhrase(text: string, phrase: string): boolean {
  return ` ${text} `.includes(` ${phrase} `);
}
