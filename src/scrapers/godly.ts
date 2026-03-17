import * as cheerio from 'cheerio';
import { createHash } from 'crypto';
import type { IndexEntry } from '../types.js';

export function parseGodlyHTML(html: string): IndexEntry[] {
  const $ = cheerio.load(html);
  const entries: IndexEntry[] = [];

  // Each card is an article.group.relative element.
  // Title: first direct div child text content (the site name overlay).
  // External URL: first anchor with target="_blank" pointing to the actual site.
  // Thumbnail: background-image CSS on the inner div[style*="background-image"].
  $('article.group').each((_, el) => {
    // Title from the first div child (the name label)
    const title = $(el).children('div').first().text().trim();
    if (!title) return;

    // External URL: anchor with target="_blank" (the visit link)
    const urlEl = $(el).find('a[target="_blank"]').first();
    let url = urlEl.attr('href') ?? '';
    // Strip the ?ref=godly tracking parameter for clean URLs
    try {
      const parsed = new URL(url);
      parsed.searchParams.delete('ref');
      url = parsed.toString().replace(/\?$/, '');
    } catch {
      // keep as-is
    }
    if (!url.startsWith('http')) return;

    // Thumbnail: extract URL from background-image inline style
    let thumbnailUrl = '';
    const bgEl = $(el).find('div[style*="background-image"]').first();
    const style = bgEl.attr('style') ?? '';
    const bgMatch = style.match(/background-image\s*:\s*url\(([^)]+)\)/);
    if (bgMatch) {
      thumbnailUrl = bgMatch[1].replace(/['"]/g, '');
    }

    // Godly does not expose tags on the listing page
    const tags: string[] = [];

    entries.push({
      id: createHash('md5').update(url).digest('hex'),
      url,
      title,
      tags,
      thumbnailUrl,
      source: 'godly',
      scrapedAt: Date.now(),
    });
  });

  return entries;
}

export async function scrapeGodly(limit = 50): Promise<IndexEntry[]> {
  const res = await fetch('https://godly.website', {
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; design-inspiration-mcp/0.1)' },
  });
  if (!res.ok) return [];
  const html = await res.text();
  return parseGodlyHTML(html).slice(0, limit);
}
