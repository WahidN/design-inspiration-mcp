import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdirSync, rmSync, writeFileSync } from 'fs';
import { join } from 'path';
import os from 'os';

// Override cache dir to a temp dir for tests
const TEST_CACHE_DIR = join(os.tmpdir(), 'design-inspiration-test-cache-' + Date.now());
process.env.DESIGN_CACHE_DIR = TEST_CACHE_DIR;

// Import AFTER setting env var
const { Cache } = await import('../src/cache.js');

describe('Cache', () => {
  let cache: InstanceType<typeof Cache>;

  beforeEach(() => {
    mkdirSync(TEST_CACHE_DIR, { recursive: true });
    cache = new Cache(TEST_CACHE_DIR);
  });

  afterEach(() => {
    rmSync(TEST_CACHE_DIR, { recursive: true, force: true });
  });

  it('returns null for missing index', async () => {
    expect(await cache.getIndex('awwwards')).toBeNull();
  });

  it('returns stale=true for index older than 24h', async () => {
    const old = Date.now() - 25 * 60 * 60 * 1000;
    await cache.saveIndex('awwwards', [], old);
    const result = await cache.getIndex('awwwards');
    expect(result?.stale).toBe(true);
  });

  it('returns stale=false for fresh index', async () => {
    await cache.saveIndex('awwwards', []);
    const result = await cache.getIndex('awwwards');
    expect(result?.stale).toBe(false);
  });

  it('returns null for missing site analysis', async () => {
    expect(await cache.getSiteAnalysis('abc123')).toBeNull();
  });

  it('roundtrips site analysis', async () => {
    const analysis = {
      url: 'https://example.com',
      screenshotPath: '/tmp/abc.png',
      palette: { colors: ['#000000'], name: 'Dark', mood: ['dark'] as const },
      fonts: { displayFont: 'Inter', bodyFont: 'Inter' },
      spacing: { base: 4, values: [4, 8, 16] },
      components: [] as const,
      summary: 'Dark site',
      analyzedAt: Date.now(),
    };
    await cache.saveSiteAnalysis('abc123', analysis as any);
    const result = await cache.getSiteAnalysis('abc123');
    expect(result?.url).toBe('https://example.com');
  });
});
