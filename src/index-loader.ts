import { cache } from './cache.js';
import { scrapeAwwwards } from './scrapers/awwwards.js';
import { scrapeGodly } from './scrapers/godly.js';
import { scrapeSiteInspire } from './scrapers/siteinspire.js';
import type { IndexEntry } from './types.js';

export async function getFullIndex(): Promise<IndexEntry[]> {
  const sources = ['awwwards', 'godly', 'siteinspire'] as const;
  const scrapers = { awwwards: scrapeAwwwards, godly: scrapeGodly, siteinspire: scrapeSiteInspire };
  const all: IndexEntry[] = [];
  for (const source of sources) {
    const cached = await cache.getIndex(source);
    if (!cached || cached.stale) {
      const fresh = await scrapers[source]();
      await cache.saveIndex(source, fresh);
      all.push(...fresh);
    } else {
      all.push(...cached.entries);
    }
  }
  return all;
}
