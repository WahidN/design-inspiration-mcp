// src/search.ts
import type { IndexEntry } from './types.js';

export function searchEntries(
  entries: IndexEntry[],
  query: string,
  limit: number
): IndexEntry[] {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (terms.length === 0) return entries.slice(0, limit);

  const scored = entries.map(entry => {
    const haystack = [
      entry.title.toLowerCase(),
      ...entry.tags.map(t => t.toLowerCase()),
    ];
    const score = terms.reduce((acc, term) => {
      return acc + haystack.filter(h => h.includes(term)).length;
    }, 0);
    return { entry, score };
  });

  return scored
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ entry }) => entry);
}
