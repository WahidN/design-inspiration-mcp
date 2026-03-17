import * as cheerio from 'cheerio';
import { createHash } from 'crypto';
import type { IndexEntry } from '../types.js';

export function parseSiteInspireHTML(html: string): IndexEntry[] {
  const $ = cheerio.load(html);
  const entries: IndexEntry[] = [];

  // Each card lives in a grid cell div containing a @container div.
  // Title: anchor with an h3 child linking to /website/...
  // External URL: anchor with href starting with https:// and target="_blank"
  // Tags: anchor links to /websites/category/... within the same card
  // Thumbnail: img.aspect-video inside the card
  $('div.\\@container').each((_, el) => {
    const titleEl = $(el).find('a h3').first();
    const title = titleEl.text().trim();
    if (!title) return;

    // External URL (target="_blank" pointing off-site)
    const urlEl = $(el).find('a[href^="https://"][target="_blank"]').first();
    let url = urlEl.attr('href') ?? '';
    // Strip tracking ref parameter
    try {
      const parsed = new URL(url);
      parsed.searchParams.delete('ref');
      url = parsed.toString().replace(/\?$/, '');
    } catch {
      // keep as-is
    }
    if (!url.startsWith('http')) return;

    // Tags: links to /websites/category/...
    const tags = $(el)
      .find('a[href^="/websites/category/"]')
      .map((_, t) => $(t).text().trim().toLowerCase())
      .get()
      .filter(Boolean);

    // Thumbnail: first img in the card
    const thumbnailUrl = $(el).find('img').first().attr('src') ?? '';

    entries.push({
      id: createHash('md5').update(url).digest('hex'),
      url,
      title,
      tags,
      thumbnailUrl,
      source: 'siteinspire',
      scrapedAt: Date.now(),
    });
  });

  return entries;
}

export async function scrapeSiteInspire(limit = 50): Promise<IndexEntry[]> {
  const res = await fetch('https://www.siteinspire.com/websites', {
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; design-inspiration-mcp/0.1)' },
  });
  if (!res.ok) return [];
  const html = await res.text();
  return parseSiteInspireHTML(html).slice(0, limit);
}
