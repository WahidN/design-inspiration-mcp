import { z } from 'zod';
import { cache, urlToId } from '../cache.js';
import { searchEntries } from '../search.js';
import { analyzeSite } from '../analyzer.js';
import { scrapeAwwwards } from '../scrapers/awwwards.js';
import { scrapeGodly } from '../scrapers/godly.js';
import { scrapeSiteInspire } from '../scrapers/siteinspire.js';
import type { IndexEntry, SiteAnalysis } from '../types.js';

export const FindLayoutsInput = z.object({
  query: z.string().min(1),
  section: z.enum(['hero', 'pricing', 'footer', 'nav', 'full-page']).optional(),
  limit: z.number().int().min(1).max(20).default(5),
  refresh: z.boolean().default(false),
});

export type FindLayoutsInput = z.infer<typeof FindLayoutsInput>;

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

async function ensureAnalysis(entry: IndexEntry, refresh = false): Promise<SiteAnalysis | null> {
  const id = urlToId(entry.url);
  const existing = await cache.getSiteAnalysis(id);
  if (existing && !existing.failed && !refresh) return existing;
  try {
    const screenshotPath = cache.screenshotPath(id);
    const analysis = await analyzeSite(entry.url, screenshotPath);
    await cache.saveSiteAnalysis(id, analysis);
    return analysis;
  } catch {
    await cache.saveSiteAnalysis(id, {
      url: entry.url, screenshotPath: '', palette: { colors: [], name: '', mood: [] },
      fonts: { displayFont: '', bodyFont: '' }, spacing: { base: 4, values: [] },
      components: [], summary: '', analyzedAt: Date.now(), failed: true, failedAt: Date.now(),
    });
    return null;
  }
}

export async function findLayouts(input: FindLayoutsInput) {
  const allEntries = await getFullIndex();
  const query = input.section ? `${input.query} ${input.section}` : input.query;
  const matched = searchEntries(allEntries, query, input.limit * 3);
  const results = [];
  for (const entry of matched) {
    if (results.length >= input.limit) break;
    const analysis = await ensureAnalysis(entry, input.refresh);
    if (!analysis) continue;
    results.push({
      title: entry.title,
      url: entry.url,
      source: entry.source,
      rating: entry.rating,
      tags: entry.tags,
      screenshotPath: analysis.screenshotPath,
      summary: analysis.summary,
      components: analysis.components,
    });
  }
  return results;
}
