# Design Inspiration MCP Server — Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a standalone MCP server that scrapes design aggregator sites and exposes structured website design data (layouts, fonts, colors, UI patterns, full analysis) through five focused tools.

**Architecture:** On-demand scraper with on-disk cache. Aggregator indexes are refreshed every 24h. Individual site analyses (Puppeteer + CSS extraction + screenshot) are cached indefinitely per URL, with `refresh` flag to force re-analysis. Five dedicated MCP tools each backed by the shared cache and scraper infrastructure.

**Tech Stack:** Node.js, TypeScript, `@modelcontextprotocol/sdk`, `puppeteer`, `cheerio`, `zod`, `vitest`

---

## File Map

| File | Responsibility |
|------|---------------|
| `package.json` | Dependencies, scripts, npm publishability |
| `tsconfig.json` | TypeScript config |
| `src/types.ts` | Shared TypeScript interfaces (IndexEntry, SiteAnalysis, Palette, etc.) |
| `src/cache.ts` | Read/write/check index + site analysis cache on disk |
| `src/scrapers/awwwards.ts` | Scrape awwwards.com listing pages → IndexEntry[] |
| `src/scrapers/godly.ts` | Scrape godly.website → IndexEntry[] |
| `src/scrapers/siteinspire.ts` | Scrape siteinspire.com → IndexEntry[] |
| `src/analyzer.ts` | Puppeteer: visit URL, extract colors/fonts/spacing/components/screenshot |
| `src/search.ts` | Keyword + tag matching against IndexEntry[] |
| `src/tools/find-layouts.ts` | MCP tool: search layouts |
| `src/tools/find-font-pairings.ts` | MCP tool: find font pairings |
| `src/tools/get-color-palettes.ts` | MCP tool: browse color palettes |
| `src/tools/study-ui-patterns.ts` | MCP tool: study UI patterns |
| `src/tools/analyze-reference.ts` | MCP tool: deep analyze any URL |
| `src/index.ts` | MCP server entry, registers all tools |
| `tests/cache.test.ts` | Unit tests for cache TTL and read/write |
| `tests/scrapers/awwwards.test.ts` | Unit tests with fixture HTML |
| `tests/scrapers/godly.test.ts` | Unit tests with fixture HTML |
| `tests/scrapers/siteinspire.test.ts` | Unit tests with fixture HTML |
| `tests/analyzer.test.ts` | Unit tests with mocked Puppeteer page |
| `tests/search.test.ts` | Unit tests for keyword/tag matching |
| `tests/fixtures/awwwards.html` | Fixture HTML for scraper tests |
| `tests/fixtures/godly.html` | Fixture HTML for scraper tests |
| `tests/fixtures/siteinspire.html` | Fixture HTML for scraper tests |

---

## Task 1: Project Scaffold

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `.gitignore`

- [ ] **Step 1: Create package.json**

```json
{
  "name": "design-inspiration-mcp",
  "version": "0.1.0",
  "description": "MCP server for web design inspiration — layouts, fonts, colors, UI patterns",
  "type": "module",
  "main": "dist/index.js",
  "bin": {
    "design-inspiration-mcp": "dist/index.js"
  },
  "scripts": {
    "build": "tsc",
    "prepare": "npm run build",
    "dev": "tsc --watch",
    "test": "vitest run",
    "test:watch": "vitest",
    "type-check": "tsc --project tsconfig.test.json --noEmit"
  },
  "dependencies": {
    "@modelcontextprotocol/sdk": "^1.0.0",
    "cheerio": "^1.0.0",
    "puppeteer": "^22.0.0",
    "zod": "^3.22.0"
  },
  "devDependencies": {
    "@types/node": "^20.0.0",
    "typescript": "^5.0.0",
    "vitest": "^1.0.0"
  },
  "engines": {
    "node": ">=18"
  }
}
```

- [ ] **Step 2: Create tsconfig.json**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "Node16",
    "moduleResolution": "Node16",
    "outDir": "dist",
    "rootDir": "src",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "declaration": true
  },
  "include": ["src"],
  "exclude": ["node_modules", "dist", "tests"]
}
```

Also create `tsconfig.test.json` so tests are type-checked separately:

```json
{
  "extends": "./tsconfig.json",
  "compilerOptions": {
    "rootDir": ".",
    "noEmit": true
  },
  "include": ["src", "tests"]
}
```

- [ ] **Step 3: Create .gitignore**

```
node_modules/
dist/
.superpowers/
```

- [ ] **Step 4: Install dependencies**

```bash
npm install
```

Expected: `node_modules/` created, no errors.

- [ ] **Step 5: Create src/ and tests/ directories and verify build works with empty entry**

```bash
mkdir -p src/tools src/scrapers tests/scrapers tests/fixtures
echo 'export {}' > src/index.ts
npm run build
```

Expected: `dist/index.js` created.

- [ ] **Step 6: Commit**

```bash
git add package.json tsconfig.json tsconfig.test.json .gitignore src/ tests/
git commit -m "chore: project scaffold"
```

---

## Task 2: Shared Types

**Files:**
- Create: `src/types.ts`

- [ ] **Step 1: Write types**

```typescript
// src/types.ts

export interface IndexEntry {
  id: string;           // md5 hash of url
  url: string;
  title: string;
  tags: string[];
  thumbnailUrl: string;
  rating?: number;      // awwwards only
  source: 'awwwards' | 'godly' | 'siteinspire';
  scrapedAt: number;    // unix ms
}

export interface ColorPalette {
  colors: string[];     // hex values, sorted by frequency
  name: string;         // e.g. "Dark warm amber"
  mood: ('dark' | 'light' | 'warm' | 'cool' | 'minimal')[];
}

export interface FontPairing {
  displayFont: string;  // heading/display font family
  bodyFont: string;     // body text font family
}

export interface SpacingScale {
  base: number;         // px
  values: number[];     // all detected values in px
}

export type ComponentType =
  | 'sticky-nav'
  | 'hero'
  | 'pricing-table'
  | 'testimonials'
  | 'cta-block'
  | 'footer-columns'
  | 'cards';

export interface SiteAnalysis {
  url: string;
  screenshotPath: string;
  palette: ColorPalette;
  fonts: FontPairing;
  spacing: SpacingScale;
  components: ComponentType[];
  summary: string;      // assembled from template
  analyzedAt: number;   // unix ms
  failed?: boolean;     // true if Puppeteer visit failed
  failedAt?: number;
}

export type SectionFilter = 'hero' | 'pricing' | 'footer' | 'nav' | 'full-page';
export type MoodFilter = 'dark' | 'light' | 'warm' | 'cool' | 'minimal';
export type PatternType = 'hero' | 'pricing' | 'navbar' | 'cta' | 'footer' | 'cards';
```

- [ ] **Step 2: Build to verify no type errors**

```bash
npm run build
```

Expected: PASS, no errors.

- [ ] **Step 3: Commit**

```bash
git add src/types.ts
git commit -m "feat: add shared types"
```

---

## Task 3: Cache Module

**Files:**
- Create: `src/cache.ts`
- Create: `tests/cache.test.ts`

The cache stores aggregator indexes in `~/.design-inspiration-cache/index/{source}.json` and site analyses in `~/.design-inspiration-cache/sites/{id}.json`. Screenshots at `~/.design-inspiration-cache/sites/{id}.png`.

- [ ] **Step 1: Write the failing tests**

```typescript
// tests/cache.test.ts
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
```

- [ ] **Step 2: Run test to verify it fails**

```bash
npm test -- tests/cache.test.ts
```

Expected: FAIL — `Cannot find module '../src/cache.js'`

- [ ] **Step 3: Implement cache.ts**

```typescript
// src/cache.ts
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'fs';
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
    if (!existsSync(path)) return null;
    const data = JSON.parse(readFileSync(path, 'utf-8'));
    const stale = Date.now() - data.savedAt > INDEX_TTL_MS;
    return { entries: data.entries, stale };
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
    if (!existsSync(path)) return null;
    return JSON.parse(readFileSync(path, 'utf-8'));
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
```

- [ ] **Step 4: Run tests to verify they pass**

```bash
npm test -- tests/cache.test.ts
```

Expected: PASS, 4 tests.

- [ ] **Step 5: Commit**

```bash
git add src/cache.ts tests/cache.test.ts
git commit -m "feat: cache module with TTL-based index freshness"
```

---

## Task 4: Search Module

**Files:**
- Create: `src/search.ts`
- Create: `tests/search.test.ts`

Keyword + tag matching. Scores entries by how many query terms appear in title or tags. Returns top N by score.

- [ ] **Step 1: Write the failing tests**

```typescript
// tests/search.test.ts
import { describe, it, expect } from 'vitest';
import { searchEntries } from '../src/search.js';
import type { IndexEntry } from '../src/types.js';

const entries: IndexEntry[] = [
  {
    id: '1', url: 'https://a.com', title: 'Stripe payments',
    tags: ['saas', 'dark', 'minimal'], thumbnailUrl: '', source: 'awwwards', scrapedAt: 0,
  },
  {
    id: '2', url: 'https://b.com', title: 'Linear project management',
    tags: ['saas', 'minimal', 'productivity'], thumbnailUrl: '', source: 'godly', scrapedAt: 0,
  },
  {
    id: '3', url: 'https://c.com', title: 'Colorful portfolio',
    tags: ['portfolio', 'colorful', 'light'], thumbnailUrl: '', source: 'siteinspire', scrapedAt: 0,
  },
];

describe('searchEntries', () => {
  it('returns entries matching query terms', () => {
    const results = searchEntries(entries, 'saas minimal', 10);
    expect(results.map(r => r.id)).toContain('1');
    expect(results.map(r => r.id)).toContain('2');
  });

  it('ranks better matches higher', () => {
    const results = searchEntries(entries, 'saas dark minimal', 10);
    expect(results[0].id).toBe('1'); // matches saas + dark + minimal
  });

  it('respects limit', () => {
    const results = searchEntries(entries, 'saas', 1);
    expect(results.length).toBe(1);
  });

  it('returns empty array for no matches', () => {
    const results = searchEntries(entries, 'ecommerce fashion', 10);
    expect(results.length).toBe(0);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
npm test -- tests/search.test.ts
```

Expected: FAIL — `Cannot find module '../src/search.js'`

- [ ] **Step 3: Implement search.ts**

```typescript
// src/search.ts
import type { IndexEntry } from './types.js';

export function searchEntries(
  entries: IndexEntry[],
  query: string,
  limit: number
): IndexEntry[] {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (terms.length === 0) return entries.slice(0, limit);

  const scored = entries.map(entry => {
    const haystack = [
      entry.title.toLowerCase(),
      ...entry.tags.map(t => t.toLowerCase()),
    ];
    const score = terms.reduce((acc, term) => {
      return acc + haystack.filter(h => h.includes(term)).length;
    }, 0);
    return { entry, score };
  });

  return scored
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ entry }) => entry);
}
```

- [ ] **Step 4: Run tests to verify they pass**

```bash
npm test -- tests/search.test.ts
```

Expected: PASS, 4 tests.

- [ ] **Step 5: Commit**

```bash
git add src/search.ts tests/search.test.ts
git commit -m "feat: keyword + tag search over index entries"
```

---

## Task 5: Awwwards Scraper

**Files:**
- Create: `src/scrapers/awwwards.ts`
- Create: `tests/fixtures/awwwards.html`
- Create: `tests/scrapers/awwwards.test.ts`

Scrapes `https://www.awwwards.com/websites/` listing pages. Each listing card has a site title, URL, tags, and rating.

> **Note:** Awwwards is a JavaScript SPA — its listing HTML may not appear in a raw `fetch()` response. Before writing the scraper, verify: `curl -s https://www.awwwards.com/websites/ | grep -i "site-name"`. If the content is absent, the `scrapeAwwwards` function needs to use Puppeteer to render the page instead of `fetch`. The `parseAwwwardsHTML` pure function and its tests remain unchanged — only the network fetch method changes.

- [ ] **Step 1: Inspect real Awwwards DOM and create fixture HTML**

Open `https://www.awwwards.com/websites/` in a browser. Open DevTools and find the selector that wraps each site listing card. Note:
- The container selector (e.g. `article.cell`, `[data-testid="website-item"]`)
- Where the site title lives (e.g. `h2.title`, `.site-name`)
- Where the external site URL is (the `<a>` that points to the actual site, not an awwwards URL)
- Where tags/categories are
- Where the rating number is
- Where the thumbnail `<img>` is

Then save a minimal HTML snippet containing 2–3 real listing cards to `tests/fixtures/awwwards.html`. This HTML must use the real class names you just found, not placeholders.

- [ ] **Step 2: Write the failing tests**

```typescript
// tests/scrapers/awwwards.test.ts
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { parseAwwwardsHTML } from '../../src/scrapers/awwwards.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(join(__dirname, '../fixtures/awwwards.html'), 'utf-8');

describe('parseAwwwardsHTML', () => {
  it('extracts at least one entry', () => {
    const entries = parseAwwwardsHTML(html);
    expect(entries.length).toBeGreaterThan(0);
  });

  it('each entry has required fields', () => {
    const entries = parseAwwwardsHTML(html);
    for (const entry of entries) {
      expect(entry.url).toMatch(/^https?:\/\//);
      expect(entry.title).toBeTruthy();
      expect(entry.source).toBe('awwwards');
      expect(Array.isArray(entry.tags)).toBe(true);
    }
  });
});
```

- [ ] **Step 3: Run test to verify it fails**

```bash
npm test -- tests/scrapers/awwwards.test.ts
```

Expected: FAIL — `Cannot find module '../../src/scrapers/awwwards.js'`

- [ ] **Step 4: Implement awwwards.ts**

Replace the placeholder selectors with the real ones identified in Step 1. The selectors below are placeholders only — the real selectors must match what you found in the live DOM and in `tests/fixtures/awwwards.html`.

```typescript
// src/scrapers/awwwards.ts
import * as cheerio from 'cheerio';
import { createHash } from 'crypto';
import type { IndexEntry } from '../types.js';

export function parseAwwwardsHTML(html: string): IndexEntry[] {
  const $ = cheerio.load(html);
  const entries: IndexEntry[] = [];

  // REPLACE these selectors with the real ones from Step 1
  $('[data-testid="website-item"], .cell-website, article.site').each((_, el) => {
    const titleEl = $(el).find('h2, h3, .title, [class*="title"]').first();
    const linkEl = $(el).find('a[href*="://"]').first();
    const tags = $(el)
      .find('[class*="tag"], [class*="category"]')
      .map((_, t) => $(t).text().trim().toLowerCase())
      .get()
      .filter(Boolean);
    const ratingEl = $(el).find('[class*="rating"], [class*="score"]').first();

    const url = linkEl.attr('href') ?? '';
    const title = titleEl.text().trim();
    if (!url || !title) return;

    entries.push({
      id: createHash('md5').update(url).digest('hex'),
      url,
      title,
      tags,
      thumbnailUrl: $(el).find('img').first().attr('src') ?? '',
      rating: ratingEl.text() ? parseFloat(ratingEl.text()) : undefined,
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
    const url = `https://www.awwwards.com/websites/?page=${page}`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; design-inspiration-mcp/0.1)' },
    });
    if (!res.ok) break;
    const html = await res.text();
    all.push(...parseAwwwardsHTML(html));
  }

  return all.slice(0, limit);
}
```

**Important:** After writing the scraper, open `https://www.awwwards.com/websites/` in a browser, inspect the DOM, and update the cheerio selectors in `parseAwwwardsHTML` to match the actual structure. Update the fixture HTML to match too.

- [ ] **Step 5: Run tests to verify they pass**

```bash
npm test -- tests/scrapers/awwwards.test.ts
```

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/scrapers/awwwards.ts tests/scrapers/awwwards.test.ts tests/fixtures/awwwards.html
git commit -m "feat: awwwards scraper"
```

---

## Task 6: Godly Scraper

**Files:**
- Create: `src/scrapers/godly.ts`
- Create: `tests/fixtures/godly.html`
- Create: `tests/scrapers/godly.test.ts`

Same pattern as Awwwards. Inspect `https://godly.website` and write the fixture + scraper to match.

> **Note:** If a site is a JavaScript SPA, its listing HTML won't appear in a raw `fetch()` response. If `parseGodlyHTML` returns zero results against real fetched HTML, the scraper needs to use Puppeteer instead of `fetch` to render the page first. Test with `curl https://godly.website | grep -i "title"` to check if content is present in the raw response before committing to `fetch`.

- [ ] **Step 1: Inspect real Godly DOM and create fixture HTML**

Open `https://godly.website` in a browser. Open DevTools and identify:
- The container selector wrapping each listing card
- Where the site title and external URL are
- Where category/tag labels are
- Where the thumbnail `<img>` is

Save a minimal HTML snippet of 2–3 real listing cards to `tests/fixtures/godly.html` using the real class names you found.

- [ ] **Step 2: Write the failing tests**

```typescript
// tests/scrapers/godly.test.ts
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { parseGodlyHTML } from '../../src/scrapers/godly.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(join(__dirname, '../fixtures/godly.html'), 'utf-8');

describe('parseGodlyHTML', () => {
  it('extracts at least one entry', () => {
    const entries = parseGodlyHTML(html);
    expect(entries.length).toBeGreaterThan(0);
  });

  it('each entry has required fields', () => {
    const entries = parseGodlyHTML(html);
    for (const entry of entries) {
      expect(entry.url).toMatch(/^https?:\/\//);
      expect(entry.title).toBeTruthy();
      expect(entry.source).toBe('godly');
    }
  });
});
```

- [ ] **Step 3: Run test to verify it fails**

```bash
npm test -- tests/scrapers/godly.test.ts
```

Expected: FAIL.

- [ ] **Step 4: Implement godly.ts**

Replace the placeholder selectors with the real ones from Step 1.

```typescript
// src/scrapers/godly.ts
import * as cheerio from 'cheerio';
import { createHash } from 'crypto';
import type { IndexEntry } from '../types.js';

export function parseGodlyHTML(html: string): IndexEntry[] {
  const $ = cheerio.load(html);
  const entries: IndexEntry[] = [];

  // REPLACE these selectors with the real ones from Step 1
  $('[class*="site"], [class*="card"], article').each((_, el) => {
    const titleEl = $(el).find('h2, h3, [class*="title"]').first();
    const linkEl = $(el).find('a').first();
    const tags = $(el)
      .find('[class*="tag"], [class*="category"]')
      .map((_, t) => $(t).text().trim().toLowerCase())
      .get()
      .filter(Boolean);

    const url = linkEl.attr('href') ?? '';
    const title = titleEl.text().trim();
    if (!url.startsWith('http') || !title) return;

    entries.push({
      id: createHash('md5').update(url).digest('hex'),
      url,
      title,
      tags,
      thumbnailUrl: $(el).find('img').first().attr('src') ?? '',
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
```

- [ ] **Step 5: Run tests to verify they pass**

```bash
npm test -- tests/scrapers/godly.test.ts
```

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/scrapers/godly.ts tests/scrapers/godly.test.ts tests/fixtures/godly.html
git commit -m "feat: godly scraper"
```

---

## Task 7: Siteinspire Scraper

**Files:**
- Create: `src/scrapers/siteinspire.ts`
- Create: `tests/fixtures/siteinspire.html`
- Create: `tests/scrapers/siteinspire.test.ts`

Same pattern. Inspect `https://www.siteinspire.com` and match its DOM.

- [ ] **Step 1: Inspect real Siteinspire DOM and create fixture HTML**

Open `https://www.siteinspire.com` in a browser. Open DevTools and identify:
- The container selector for each listing card
- Where the site title and external URL are
- Where style/subject/type tag labels are
- Where the thumbnail `<img>` is

Save a minimal HTML snippet of 2–3 real listing cards to `tests/fixtures/siteinspire.html` using real class names.

- [ ] **Step 2: Write the failing tests**

```typescript
// tests/scrapers/siteinspire.test.ts
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { parseSiteInspireHTML } from '../../src/scrapers/siteinspire.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(join(__dirname, '../fixtures/siteinspire.html'), 'utf-8');

describe('parseSiteInspireHTML', () => {
  it('extracts at least one entry', () => {
    const entries = parseSiteInspireHTML(html);
    expect(entries.length).toBeGreaterThan(0);
  });

  it('each entry has required fields', () => {
    const entries = parseSiteInspireHTML(html);
    for (const entry of entries) {
      expect(entry.url).toMatch(/^https?:\/\//);
      expect(entry.title).toBeTruthy();
      expect(entry.source).toBe('siteinspire');
    }
  });
});
```

- [ ] **Step 3: Run test to verify it fails**

```bash
npm test -- tests/scrapers/siteinspire.test.ts
```

- [ ] **Step 4: Implement siteinspire.ts**

Replace the placeholder selectors with the real ones from Step 1.

```typescript
// src/scrapers/siteinspire.ts
import * as cheerio from 'cheerio';
import { createHash } from 'crypto';
import type { IndexEntry } from '../types.js';

export function parseSiteInspireHTML(html: string): IndexEntry[] {
  const $ = cheerio.load(html);
  const entries: IndexEntry[] = [];

  // REPLACE these selectors with the real ones from Step 1
  $('.site, [class*="site-item"], article').each((_, el) => {
    const titleEl = $(el).find('h2, h3, .title, [class*="title"]').first();
    const linkEl = $(el).find('a[href*="://"]').first();
    const tags = $(el)
      .find('[class*="tag"], [class*="style"], [class*="subject"]')
      .map((_, t) => $(t).text().trim().toLowerCase())
      .get()
      .filter(Boolean);

    const url = linkEl.attr('href') ?? '';
    const title = titleEl.text().trim();
    if (!url.startsWith('http') || !title) return;

    entries.push({
      id: createHash('md5').update(url).digest('hex'),
      url,
      title,
      tags,
      thumbnailUrl: $(el).find('img').first().attr('src') ?? '',
      source: 'siteinspire',
      scrapedAt: Date.now(),
    });
  });

  return entries;
}

export async function scrapeSiteInspire(limit = 50): Promise<IndexEntry[]> {
  const res = await fetch('https://www.siteinspire.com', {
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; design-inspiration-mcp/0.1)' },
  });
  if (!res.ok) return [];
  const html = await res.text();
  return parseSiteInspireHTML(html).slice(0, limit);
}
```

- [ ] **Step 5: Run tests to verify they pass**

```bash
npm test -- tests/scrapers/siteinspire.test.ts
```

- [ ] **Step 6: Commit**

```bash
git add src/scrapers/siteinspire.ts tests/scrapers/siteinspire.test.ts tests/fixtures/siteinspire.html
git commit -m "feat: siteinspire scraper"
```

---

## Task 8: Analyzer (Puppeteer)

**Files:**
- Create: `src/analyzer.ts`
- Create: `tests/analyzer.test.ts`

Visits a URL with Puppeteer, extracts design tokens, takes a screenshot, assembles a summary.

- [ ] **Step 1: Write the failing tests**

```typescript
// tests/analyzer.test.ts
import { describe, it, expect, vi } from 'vitest';
import { buildSummary, extractPalette, extractFonts, extractSpacing, detectComponents } from '../src/analyzer.js';

describe('buildSummary', () => {
  it('assembles a readable summary from tokens', () => {
    const summary = buildSummary(
      { colors: ['#111111', '#ff6600'], name: 'Dark warm', mood: ['dark', 'warm'] },
      { displayFont: 'Fraunces', bodyFont: 'Inter' },
      ['sticky-nav', 'hero', 'cta-block']
    );
    expect(summary).toContain('Fraunces');
    expect(summary).toContain('Inter');
    expect(summary).toContain('dark');
  });
});

describe('extractPalette', () => {
  it('deduplicates and limits colors', () => {
    const colors = ['#ff0000', '#ff0000', '#00ff00', '#0000ff', '#ffffff',
                    '#000000', '#aabbcc', '#112233', '#445566'];
    const palette = extractPalette(colors);
    expect(palette.colors.length).toBeLessThanOrEqual(8);
    expect(new Set(palette.colors).size).toBe(palette.colors.length);
  });

  it('detects dark mood when dark colors dominate', () => {
    const palette = extractPalette(['#111111', '#222222', '#333333', '#ffffff']);
    expect(palette.mood).toContain('dark');
  });
});

describe('extractFonts', () => {
  it('returns display and body fonts', () => {
    const fonts = extractFonts(['Fraunces, serif', 'Inter, sans-serif'], ['Inter, sans-serif']);
    expect(fonts.displayFont).toContain('Fraunces');
    expect(fonts.bodyFont).toContain('Inter');
  });

  it('falls back gracefully when arrays are empty', () => {
    const fonts = extractFonts([], []);
    expect(fonts.displayFont).toBeTruthy();
    expect(fonts.bodyFont).toBeTruthy();
  });
});

describe('extractSpacing', () => {
  it('infers base from smallest common value', () => {
    const spacing = extractSpacing([4, 8, 16, 24, 32, 48, 64, 4, 8, 4]);
    expect(spacing.base).toBe(4);
  });
});

describe('detectComponents', () => {
  it('returns component types from class name hints', () => {
    const classNames = ['sticky-header', 'hero-section', 'pricing-table', 'footer-grid'];
    const components = detectComponents(classNames);
    expect(components).toContain('sticky-nav');
    expect(components).toContain('hero');
    expect(components).toContain('pricing-table');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
npm test -- tests/analyzer.test.ts
```

Expected: FAIL.

- [ ] **Step 3: Implement analyzer.ts (pure functions first)**

```typescript
// src/analyzer.ts
import puppeteer from 'puppeteer';
import { writeFileSync } from 'fs';
import type { ColorPalette, FontPairing, SpacingScale, ComponentType, SiteAnalysis } from './types.js';

// --- Pure extraction functions (testable without Puppeteer) ---

export function extractPalette(rawColors: string[]): ColorPalette {
  const freq = new Map<string, number>();
  for (const c of rawColors) {
    const norm = c.toLowerCase().trim();
    freq.set(norm, (freq.get(norm) ?? 0) + 1);
  }

  const sorted = [...freq.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([color]) => color)
    .slice(0, 8);

  const darkCount = sorted.filter(c => isDark(c)).length;
  const warmCount = sorted.filter(c => isWarm(c)).length;
  const mood: ColorPalette['mood'] = [];
  if (darkCount > sorted.length / 2) mood.push('dark'); else mood.push('light');
  if (warmCount > 1) mood.push('warm'); else mood.push('cool');
  if (sorted.length <= 4) mood.push('minimal');

  return { colors: sorted, name: mood.join(' '), mood };
}

function isDark(hex: string): boolean {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return (r * 299 + g * 587 + b * 114) / 1000 < 128;
}

function isWarm(hex: string): boolean {
  if (hex.length < 7) return false;
  const r = parseInt(hex.slice(1, 3), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return r > b + 30;
}

export function extractFonts(headingFonts: string[], bodyFonts: string[]): FontPairing {
  const clean = (f: string) => f.split(',')[0].trim().replace(/['"]/g, '');
  return {
    displayFont: headingFonts.length > 0 ? clean(headingFonts[0]) : 'sans-serif',
    bodyFont: bodyFonts.length > 0 ? clean(bodyFonts[0]) : 'sans-serif',
  };
}

export function extractSpacing(values: number[]): SpacingScale {
  const sorted = [...new Set(values)].sort((a, b) => a - b).filter(v => v > 0);
  const base = sorted[0] ?? 4;
  return { base, values: sorted };
}

export function detectComponents(classNames: string[]): ComponentType[] {
  const all = classNames.join(' ').toLowerCase();
  const found: ComponentType[] = [];
  if (/sticky|fixed.*nav|nav.*fixed/.test(all)) found.push('sticky-nav');
  if (/hero/.test(all)) found.push('hero');
  if (/pric/.test(all)) found.push('pricing-table');
  if (/testimonial|review/.test(all)) found.push('testimonials');
  if (/cta|call.to.action/.test(all)) found.push('cta-block');
  if (/footer.*col|footer.*grid/.test(all)) found.push('footer-columns');
  if (/card-grid|card-list|cards/.test(all)) found.push('cards');
  return found;
}

export function buildSummary(
  palette: ColorPalette,
  fonts: FontPairing,
  components: ComponentType[]
): string {
  const theme = palette.mood.includes('dark') ? 'Dark theme' : 'Light theme';
  const fontPart = `${fonts.displayFont} + ${fonts.bodyFont} pairing`;
  const accentColor = palette.colors.find(c => isWarm(c));
  const accentPart = accentColor ? `warm accent (${accentColor})` : palette.colors[1] ?? '';
  const componentPart = components.slice(0, 2).join(', ');
  return [theme, fontPart, accentPart, componentPart].filter(Boolean).join(', ') + '.';
}

// --- Puppeteer integration ---

export async function analyzeSite(url: string, screenshotPath: string): Promise<SiteAnalysis> {
  const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox'] });
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });
    await page.goto(url, { waitUntil: 'networkidle2', timeout: 30000 });

    // Extract colors
    const rawColors = await page.evaluate(() => {
      const colors: string[] = [];
      document.querySelectorAll('*').forEach(el => {
        const s = window.getComputedStyle(el);
        ['color', 'backgroundColor', 'borderColor'].forEach(prop => {
          const val = s.getPropertyValue(prop.replace(/[A-Z]/g, c => `-${c.toLowerCase()}`));
          if (val && val !== 'rgba(0, 0, 0, 0)' && val !== 'transparent') colors.push(val);
        });
      });
      return colors;
    });

    // Convert rgb() to hex
    const hexColors = rawColors.map(rgbToHex).filter(Boolean) as string[];

    // Extract fonts
    const headingFonts = await page.evaluate(() => {
      return Array.from(document.querySelectorAll('h1,h2,h3'))
        .map(el => window.getComputedStyle(el).fontFamily);
    });
    const bodyFonts = await page.evaluate(() => {
      return Array.from(document.querySelectorAll('p,li,span'))
        .map(el => window.getComputedStyle(el).fontFamily)
        .slice(0, 10);
    });

    // Extract spacing
    const spacingValues = await page.evaluate(() => {
      const vals: number[] = [];
      document.querySelectorAll('*').forEach(el => {
        const s = window.getComputedStyle(el);
        ['padding', 'margin', 'gap'].forEach(prop => {
          const v = parseFloat(s.getPropertyValue(prop));
          if (!isNaN(v) && v > 0 && v < 200) vals.push(v);
        });
      });
      return vals;
    });

    // Extract class names for component detection
    const classNames = await page.evaluate(() => {
      return Array.from(document.querySelectorAll('[class]'))
        .map(el => el.className)
        .filter(c => typeof c === 'string');
    });

    // Screenshot
    await page.screenshot({ path: screenshotPath as `${string}.png`, fullPage: true });

    const palette = extractPalette(hexColors);
    const fonts = extractFonts(headingFonts, bodyFonts);
    const spacing = extractSpacing(spacingValues);
    const components = detectComponents(classNames);
    const summary = buildSummary(palette, fonts, components);

    return { url, screenshotPath, palette, fonts, spacing, components, summary, analyzedAt: Date.now() };
  } finally {
    await browser.close();
  }
}

function rgbToHex(rgb: string): string | null {
  const m = rgb.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  if (!m) return null;
  return '#' + [m[1], m[2], m[3]].map(n => parseInt(n).toString(16).padStart(2, '0')).join('');
}
```

- [ ] **Step 4: Run tests to verify they pass**

```bash
npm test -- tests/analyzer.test.ts
```

Expected: PASS, all pure-function tests.

- [ ] **Step 5: Commit**

```bash
git add src/analyzer.ts tests/analyzer.test.ts
git commit -m "feat: site analyzer with Puppeteer and design token extraction"
```

---

## Task 9: MCP Tools

**Files:**
- Create: `src/tools/find-layouts.ts`
- Create: `src/tools/find-font-pairings.ts`
- Create: `src/tools/get-color-palettes.ts`
- Create: `src/tools/study-ui-patterns.ts`
- Create: `src/tools/analyze-reference.ts`

Each tool follows the same pattern: validate input with Zod → load + refresh index if stale → search/filter → fetch analyses for top results → return structured result.

- [ ] **Step 1: Implement find-layouts.ts**

```typescript
// src/tools/find-layouts.ts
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
  refresh: z.boolean().default(false), // forces re-analysis of cached sites
});

export type FindLayoutsInput = z.infer<typeof FindLayoutsInput>;

async function getFullIndex(): Promise<IndexEntry[]> {
  const sources = ['awwwards', 'godly', 'siteinspire'] as const;
  const scrapers = { awwwards: scrapeAwwwards, godly: scrapeGodly, siteinspire: scrapeSiteInspire };
  const all: IndexEntry[] = [];

  for (const source of sources) {
    let cached = await cache.getIndex(source);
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
```

- [ ] **Step 2: Implement find-font-pairings.ts**

```typescript
// src/tools/find-font-pairings.ts
import { z } from 'zod';
import { cache, urlToId } from '../cache.js';
import { searchEntries } from '../search.js';
import { analyzeSite } from '../analyzer.js';
import { scrapeAwwwards } from '../scrapers/awwwards.js';
import { scrapeGodly } from '../scrapers/godly.js';
import { scrapeSiteInspire } from '../scrapers/siteinspire.js';
import type { IndexEntry } from '../types.js';

export const FindFontPairingsInput = z.object({
  query: z.string().min(1),
  base_font: z.string().optional(),
  limit: z.number().int().min(1).max(20).default(5),
  refresh: z.boolean().default(false),
});

export type FindFontPairingsInput = z.infer<typeof FindFontPairingsInput>;

async function getFullIndex(): Promise<IndexEntry[]> {
  const sources = ['awwwards', 'godly', 'siteinspire'] as const;
  const scrapers = { awwwards: scrapeAwwwards, godly: scrapeGodly, siteinspire: scrapeSiteInspire };
  const all: IndexEntry[] = [];
  for (const source of sources) {
    let cached = await cache.getIndex(source);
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

export async function findFontPairings(input: FindFontPairingsInput) {
  const allEntries = await getFullIndex();
  const matched = searchEntries(allEntries, input.query, input.limit * 3);

  const seen = new Set<string>();
  const results = [];

  for (const entry of matched) {
    if (results.length >= input.limit) break;
    const id = urlToId(entry.url);
    let analysis = await cache.getSiteAnalysis(id);
    if (!analysis) {
      try {
        analysis = await analyzeSite(entry.url, cache.screenshotPath(id));
        await cache.saveSiteAnalysis(id, analysis);
      } catch { continue; }
    }
    if (analysis.failed) continue;

    // Filter by base_font if provided
    if (input.base_font) {
      const base = input.base_font.toLowerCase();
      const { displayFont, bodyFont } = analysis.fonts;
      if (!displayFont.toLowerCase().includes(base) && !bodyFont.toLowerCase().includes(base)) {
        continue;
      }
    }

    const key = `${analysis.fonts.displayFont}+${analysis.fonts.bodyFont}`;
    if (seen.has(key)) continue;
    seen.add(key);

    results.push({
      displayFont: analysis.fonts.displayFont,
      bodyFont: analysis.fonts.bodyFont,
      seenOn: { title: entry.title, url: entry.url },
      summary: analysis.summary,
    });
  }

  return results;
}
```

- [ ] **Step 3: Implement get-color-palettes.ts**

```typescript
// src/tools/get-color-palettes.ts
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
    let cached = await cache.getIndex(source);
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
    if (!analysis) {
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
```

- [ ] **Step 4: Implement study-ui-patterns.ts**

```typescript
// src/tools/study-ui-patterns.ts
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
    let cached = await cache.getIndex(source);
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
    if (!analysis) {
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
```

- [ ] **Step 5: Implement analyze-reference.ts**

```typescript
// src/tools/analyze-reference.ts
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

  if (existing && !existing.failed && !input.refresh) {
    return existing;
  }

  const screenshotPath = cache.screenshotPath(id);
  const analysis = await analyzeSite(input.url, screenshotPath);
  await cache.saveSiteAnalysis(id, analysis);
  return analysis;
}
```

- [ ] **Step 6: Build to verify no type errors**

```bash
npm run build
```

Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add src/tools/
git commit -m "feat: all five MCP tool implementations"
```

---

## Task 10: MCP Server Entry

**Files:**
- Modify: `src/index.ts`

Registers all five tools with the MCP SDK and starts the stdio server.

- [ ] **Step 1: Implement src/index.ts**

```typescript
#!/usr/bin/env node
// src/index.ts
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import { ZodError } from 'zod';

import { FindLayoutsInput, findLayouts } from './tools/find-layouts.js';
import { FindFontPairingsInput, findFontPairings } from './tools/find-font-pairings.js';
import { GetColorPalettesInput, getColorPalettes } from './tools/get-color-palettes.js';
import { StudyUIPatternsInput, studyUIPatterns } from './tools/study-ui-patterns.js';
import { AnalyzeReferenceInput, analyzeReference } from './tools/analyze-reference.js';

const server = new Server(
  { name: 'design-inspiration', version: '0.1.0' },
  { capabilities: { tools: {} } }
);

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [
    {
      name: 'find_layouts',
      description: 'Search for website layouts matching a description. Returns screenshots, summaries, and source URLs from top design aggregators.',
      inputSchema: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Natural language description, e.g. "SaaS landing page with sticky pricing"' },
          section: { type: 'string', enum: ['hero', 'pricing', 'footer', 'nav', 'full-page'], description: 'Optional page section filter' },
          limit: { type: 'number', default: 5 },
          refresh: { type: 'boolean', default: false },
        },
        required: ['query'],
      },
    },
    {
      name: 'find_font_pairings',
      description: 'Find display + body font combinations used on real professionally designed websites.',
      inputSchema: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Style/mood description, e.g. "editorial high contrast"' },
          base_font: { type: 'string', description: 'Find pairings for a font you already use, e.g. "Inter"' },
          limit: { type: 'number', default: 5 },
        },
        required: ['query'],
      },
    },
    {
      name: 'get_color_palettes',
      description: 'Browse color palettes extracted from professionally designed websites.',
      inputSchema: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Description, e.g. "dark with warm accent"' },
          mood: { type: 'string', enum: ['dark', 'light', 'warm', 'cool', 'minimal'] },
          limit: { type: 'number', default: 5 },
        },
        required: ['query'],
      },
    },
    {
      name: 'study_ui_patterns',
      description: 'Study how top sites handle specific UI components like heroes, pricing tables, navbars, CTAs.',
      inputSchema: {
        type: 'object',
        properties: {
          pattern_type: { type: 'string', enum: ['hero', 'pricing', 'navbar', 'cta', 'footer', 'cards'] },
          query: { type: 'string', description: 'Additional filter, e.g. "comparison table"' },
          limit: { type: 'number', default: 5 },
        },
        required: ['pattern_type'],
      },
    },
    {
      name: 'analyze_reference',
      description: 'Deep analysis of any website URL — extracts colors, fonts, spacing, component inventory, and takes a screenshot.',
      inputSchema: {
        type: 'object',
        properties: {
          url: { type: 'string', description: 'URL to analyze' },
          refresh: { type: 'boolean', default: false, description: 'Force re-analysis even if cached' },
        },
        required: ['url'],
      },
    },
  ],
}));

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  try {
    let result: unknown;

    if (name === 'find_layouts') {
      result = await findLayouts(FindLayoutsInput.parse(args));
    } else if (name === 'find_font_pairings') {
      result = await findFontPairings(FindFontPairingsInput.parse(args));
    } else if (name === 'get_color_palettes') {
      result = await getColorPalettes(GetColorPalettesInput.parse(args));
    } else if (name === 'study_ui_patterns') {
      result = await studyUIPatterns(StudyUIPatternsInput.parse(args));
    } else if (name === 'analyze_reference') {
      result = await analyzeReference(AnalyzeReferenceInput.parse(args));
    } else {
      return { content: [{ type: 'text', text: `Unknown tool: ${name}` }], isError: true };
    }

    return {
      content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
    };
  } catch (err) {
    const message = err instanceof ZodError
      ? `Invalid input: ${err.errors.map(e => e.message).join(', ')}`
      : err instanceof Error ? err.message : String(err);
    return { content: [{ type: 'text', text: message }], isError: true };
  }
});

const transport = new StdioServerTransport();
await server.connect(transport);
```

- [ ] **Step 2: Build**

```bash
npm run build
```

Expected: `dist/index.js` built without errors.

- [ ] **Step 3: Smoke test — list tools**

```bash
echo '{"jsonrpc":"2.0","id":1,"method":"tools/list","params":{}}' | node dist/index.js
```

Expected: JSON response listing all 5 tools.

- [ ] **Step 4: Commit**

```bash
git add src/index.ts
git commit -m "feat: MCP server entry with all five tools registered"
```

---

## Task 11: Register with Claude Code

**Files:**
- Modify: `~/.claude/settings.json`

- [ ] **Step 1: Add MCP server to Claude Code settings**

Open `~/.claude/settings.json` and add under `"mcpServers"`:

```json
"design-inspiration": {
  "command": "node",
  "args": ["/Users/wavywahid/Documents/Projects/design-inspiration-mcp/dist/index.js"]
}
```

- [ ] **Step 2: Restart Claude Code and verify the tools appear**

Restart your Claude Code session. Run:

```
/mcp
```

Expected: `design-inspiration` server listed as connected, with 5 tools visible.

- [ ] **Step 3: Live smoke test**

Ask Claude: `Use find_layouts to find SaaS landing pages with a hero section`

Expected: Results with titles, URLs, and screenshot paths returned.

- [ ] **Step 4: Commit final state**

```bash
cd /Users/wavywahid/Documents/Projects/design-inspiration-mcp
git add -A
git commit -m "chore: register MCP server with Claude Code"
```

