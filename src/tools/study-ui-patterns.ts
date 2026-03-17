import { z } from 'zod';
import { cache, urlToId } from '../cache.js';
import { searchEntries } from '../search.js';
import { analyzeSite } from '../analyzer.js';
import { scrapeAwwwards } from '../scrapers/awwwards.js';
import { scrapeGodly } from '../scrapers/godly.js';
import { scrapeSiteInspire } from '../scrapers/siteinspire.js';
import type { IndexEntry, PatternType } from '../types.js';

const PATTERN_TO_COMPONENT: Record<PatternType, string> = {
  hero: 'hero',
  pricing: 'pricing-table',
  navbar: 'sticky-nav',
  cta: 'cta-block',
  footer: 'footer-columns',
  cards: 'cards',
};

export const StudyUIPatternsInput = z.object({
  pattern_type: z.enum(['hero', 'pricing', 'navbar', 'cta', 'footer', 'cards']),
  query: z.string().optional(),
  limit: z.number().int().min(1).max(20).default(5),
  refresh: z.boolean().default(false),
});

export type StudyUIPatternsInput = z.infer<typeof StudyUIPatternsInput>;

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

export async function studyUIPatterns(input: StudyUIPatternsInput) {
  const allEntries = await getFullIndex();
  const q = [input.pattern_type, input.query].filter(Boolean).join(' ');
  const matched = searchEntries(allEntries, q, input.limit * 4);
  const targetComponent = PATTERN_TO_COMPONENT[input.pattern_type];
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
    if (!analysis.components.some(c => c.includes(targetComponent.split('-')[0]))) continue;
    results.push({
      title: entry.title,
      url: entry.url,
      screenshotPath: analysis.screenshotPath,
      patternType: input.pattern_type,
      components: analysis.components,
      summary: analysis.summary,
    });
  }
  return results;
}
