import { z } from 'zod';
import { cache, urlToId } from '../cache.js';
import { analyzeSite } from '../analyzer.js';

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
  const analysis = await analyzeSite(input.url, screenshotPath);
  await cache.saveSiteAnalysis(id, analysis);
  return analysis;
}
