import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { join } from 'path';
import { createHash } from 'crypto';
import type { IndexEntry, SiteAnalysis } from './types.js';

const INDEX_TTL_MS = 24 * 60 * 60 * 1000; // 24h

export function urlToId(url: string): string {
  return createHash('md5').update(url).digest('hex');
}

export class Cache {
  private indexDir: string;
  private sitesDir: string;

  constructor(cacheDir: string) {
    this.indexDir = join(cacheDir, 'index');
    this.sitesDir = join(cacheDir, 'sites');
    mkdirSync(this.indexDir, { recursive: true });
    mkdirSync(this.sitesDir, { recursive: true });
  }

  async getIndex(
    source: 'awwwards' | 'godly' | 'siteinspire'
  ): Promise<{ entries: IndexEntry[]; stale: boolean } | null> {
    const path = join(this.indexDir, `${source}.json`);
    try {
      const data = JSON.parse(readFileSync(path, 'utf-8'));
      const stale = Date.now() - data.savedAt > INDEX_TTL_MS;
      return { entries: data.entries, stale };
    } catch {
      return null;
    }
  }

  async saveIndex(
    source: 'awwwards' | 'godly' | 'siteinspire',
    entries: IndexEntry[],
    savedAt = Date.now()
  ): Promise<void> {
    const path = join(this.indexDir, `${source}.json`);
    writeFileSync(path, JSON.stringify({ savedAt, entries }, null, 2));
  }

  async getSiteAnalysis(id: string): Promise<SiteAnalysis | null> {
    const path = join(this.sitesDir, `${id}.json`);
    try {
      return JSON.parse(readFileSync(path, 'utf-8'));
    } catch {
      return null;
    }
  }

  async saveSiteAnalysis(id: string, analysis: SiteAnalysis): Promise<void> {
    const path = join(this.sitesDir, `${id}.json`);
    writeFileSync(path, JSON.stringify(analysis, null, 2));
  }

  screenshotPath(id: string): string {
    return join(this.sitesDir, `${id}.png`);
  }
}

const cacheDir =
  process.env.DESIGN_CACHE_DIR ??
  join(process.env.HOME ?? '~', '.design-inspiration-cache');

export const cache = new Cache(cacheDir);
