import { z } from 'zod';
import { cache, urlToId } from '../cache.js';
import { analyzeSite } from '../analyzer.js';
import type { SiteAnalysis } from '../types.js';

export const AnalyzeReferenceInput = z.object({
  url: z.string().url(),
  refresh: z.boolean().default(false),
});

export type AnalyzeReferenceInput = z.infer<typeof AnalyzeReferenceInput>;

export async function analyzeReference(input: AnalyzeReferenceInput) {
  const id = urlToId(input.url);
  const existing = await cache.getSiteAnalysis(id);
  if (existing && !existing.failed && !input.refresh) return existing;
  const screenshotPath = cache.screenshotPath(id);
  try {
    const analysis = await analyzeSite(input.url, screenshotPath);
    await cache.saveSiteAnalysis(id, analysis);
    return analysis;
  } catch {
    const failed: SiteAnalysis = {
      url: input.url, screenshotPath: '',
      palette: { colors: [], name: '', mood: [] },
      fonts: { displayFont: '', bodyFont: '' },
      spacing: { base: 4, values: [] },
      components: [],
      summary: '', analyzedAt: Date.now(), failed: true, failedAt: Date.now(),
    };
    await cache.saveSiteAnalysis(id, failed);
    return failed;
  }
}
