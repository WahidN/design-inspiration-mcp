import { z } from 'zod';
import { cache, urlToId } from '../cache.js';
import { searchEntries } from '../search.js';
import { analyzeSite } from '../analyzer.js';
import { scrapeAwwwards } from '../scrapers/awwwards.js';
import { scrapeGodly } from '../scrapers/godly.js';
import { scrapeSiteInspire } from '../scrapers/siteinspire.js';
import type { IndexEntry, MoodFilter } from '../types.js';

export const GetColorPalettesInput = z.object({
  query: z.string().min(1),
  mood: z.enum(['dark', 'light', 'warm', 'cool', 'minimal']).optional(),
  limit: z.number().int().min(1).max(20).default(5),
  refresh: z.boolean().default(false),
});

export type GetColorPalettesInput = z.infer<typeof GetColorPalettesInput>;

async function getFullIndex(): Promise<IndexEntry[]> {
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

export async function getColorPalettes(input: GetColorPalettesInput) {
  const allEntries = await getFullIndex();
  const matched = searchEntries(allEntries, input.query, input.limit * 3);
  const results = [];
  for (const entry of matched) {
    if (results.length >= input.limit) break;
    const id = urlToId(entry.url);
    let analysis = await cache.getSiteAnalysis(id);
    if (!analysis || (input.refresh && !analysis.failed)) {
      try {
        analysis = await analyzeSite(entry.url, cache.screenshotPath(id));
        await cache.saveSiteAnalysis(id, analysis);
      } catch { continue; }
    }
    if (analysis.failed) continue;
    if (input.mood && !analysis.palette.mood.includes(input.mood as MoodFilter)) continue;
    results.push({
      colors: analysis.palette.colors,
      name: analysis.palette.name,
      mood: analysis.palette.mood,
      seenOn: { title: entry.title, url: entry.url },
    });
  }
  return results;
}
