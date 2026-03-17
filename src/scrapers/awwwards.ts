import * as cheerio from 'cheerio';
import { createHash } from 'crypto';
import type { IndexEntry } from '../types.js';

const THUMB_BASE = 'https://assets.awwwards.com/awards/media/cache/thumb_440_330/';

export function parseAwwwardsHTML(html: string): IndexEntry[] {
  const $ = cheerio.load(html);
  const entries: IndexEntry[] = [];

  // Each site card is an li.js-collectable with a JSON data attribute containing
  // title, tags, slug, and thumbnail path. The external URL is on the visit-count link.
  $('li.js-collectable').each((_, el) => {
    const raw = $(el).attr('data-collectable-model-value');
    if (!raw) return;

    let data: {
      title?: string;
      tags?: string[];
      images?: { thumbnail?: string };
    };
    try {
      data = JSON.parse(raw);
    } catch {
      return;
    }

    const title = data.title?.trim();
    if (!title) return;

    // External URL: the visit-count anchor pointing to the actual website
    const urlEl = $(el).find('a[data-controller="visit-count"]').first();
    const url = urlEl.attr('href') ?? '';
    if (!url.startsWith('http')) return;

    const tags = (data.tags ?? []).map(t => t.toLowerCase().trim()).filter(Boolean);

    const thumbPath = data.images?.thumbnail ?? '';
    const thumbnailUrl = thumbPath ? `${THUMB_BASE}${thumbPath}` : '';

    entries.push({
      id: createHash('md5').update(url).digest('hex'),
      url,
      title,
      tags,
      thumbnailUrl,
      source: 'awwwards',
      scrapedAt: Date.now(),
    });
  });

  return entries;
}

export async function scrapeAwwwards(limit = 50): Promise<IndexEntry[]> {
  const pages = Math.ceil(limit / 10);
  const all: IndexEntry[] = [];

  for (let page = 1; page <= pages && all.length < limit; page++) {
    const url = `https://www.awwwards.com/websites/nominees/?page=${page}`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; design-inspiration-mcp/0.1)' },
    });
    if (!res.ok) break;
    const html = await res.text();
    all.push(...parseAwwwardsHTML(html));
  }

  return all.slice(0, limit);
}
