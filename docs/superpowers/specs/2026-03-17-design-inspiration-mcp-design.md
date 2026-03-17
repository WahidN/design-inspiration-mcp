# Design Inspiration MCP Server — Design Spec

**Date:** 2026-03-17
**Status:** Approved

---

## Overview

A standalone MCP server that gives AI agents (Claude Code) access to real website design inspiration. The server scrapes top design aggregator sites, analyzes individual websites with a headless browser, and exposes structured design data through five focused MCP tools.

Primary use case: an agent building a website asks the server for layout references, font pairings, color palettes, or UI pattern examples — and gets back structured data it can act on.

---

## Architecture

```
design-inspiration-mcp/
├── src/
│   ├── index.ts              # MCP server entry, tool registration
│   ├── tools/
│   │   ├── find-layouts.ts
│   │   ├── find-font-pairings.ts
│   │   ├── get-color-palettes.ts
│   │   ├── study-ui-patterns.ts
│   │   └── analyze-reference.ts
│   ├── scrapers/
│   │   ├── awwwards.ts       # Scrape listing pages
│   │   ├── godly.ts
│   │   └── siteinspire.ts
│   ├── analyzer.ts           # Puppeteer: visit site, extract tokens + screenshot
│   └── cache.ts              # On-disk JSON cache with on-demand refresh
├── package.json
└── tsconfig.json
```

### Data Flow

1. Tool called with a query (e.g. `find_layouts("SaaS pricing table")`)
2. `cache.ts` checks if the aggregator index is fresh — if stale (>24h), scrapes listing pages
3. Index filtered/searched against the query using keyword + tag matching
4. For each matched result, `cache.ts` checks if full site analysis is cached
5. If not cached, `analyzer.ts` opens Puppeteer, visits the site, extracts design tokens + screenshot
6. Result cached to disk, returned to the agent

---

## MCP Tools

### `find_layouts(query, section?)`
Search for website layouts matching a description.

- **`query`** — natural language description (e.g. `"SaaS landing page with sticky pricing"`)
- **`section`** _(optional)_ — filter by page section: `"hero"` | `"pricing"` | `"footer"` | `"nav"` | `"full-page"`
- **`limit`** _(optional, default 5)_ — max number of results to return
- **Returns:** list of sites with screenshot path, layout description, source URL, aggregator rating

### `find_font_pairings(query, base_font?)`
Find font combinations used on real sites.

- **`query`** — style/mood description (e.g. `"editorial, high contrast"`)
- **`base_font`** _(optional)_ — find pairings for a font already in use (e.g. `"Inter"`)
- **Returns:** display font + body font pairs, sample description, sites where seen

### `get_color_palettes(query, mood?)`
Browse color palettes extracted from professionally designed websites.

- **`query`** — description (e.g. `"dark with warm accent"`)
- **`mood`** _(optional)_ — `"dark"` | `"light"` | `"warm"` | `"cool"` | `"minimal"`
- **Returns:** hex values, palette name, contrast ratios, sites where extracted

### `study_ui_patterns(pattern_type, query?)`
Study how top sites handle specific UI components.

- **`pattern_type`** — `"hero"` | `"pricing"` | `"navbar"` | `"cta"` | `"footer"` | `"cards"`
- **`query`** _(optional)_ — additional filter (e.g. `"comparison table"`)
- **`limit`** _(optional, default 5)_ — max number of results to return
- **Returns:** screenshots, structural breakdown, copy patterns, interaction notes

### `analyze_reference(url, refresh?)`
Deep analysis of any website URL.

- **`url`** — the website to analyze
- **`refresh`** _(optional, default false)_ — force re-analysis even if cached
- **Returns:** full layout structure, color palette (hex), font stack, spacing scale, component inventory, design summary, screenshot path

---

## Data Extraction (analyzer.ts)

Puppeteer visits each site and extracts:

**Colors**
All unique colors from `color`, `background-color`, `border-color` in computed styles. Deduplicated, sorted by frequency, grouped into a palette of 5–8 dominant colors with hex values.

**Fonts**
`font-family` values from headings (`h1`–`h3`) and body text, extracted separately. Resolved to actual loaded fonts where possible. Output as a display/heading font paired with a body font.

**Spacing scale**
Common `padding`, `margin`, `gap` values to infer the spacing system (e.g. 4px base, 8/16/24/32/48/64px scale).

**Component inventory**
Detects presence of: sticky nav, hero section, pricing table, testimonials, CTA blocks, footer columns. Based on DOM structure heuristics (landmark elements, class names, section heights).

**Screenshot**
Full-page PNG saved to disk alongside the cache entry. Returned as an absolute file path. This assumes the MCP client has local filesystem access — this server is designed for local use with Claude Code, not remote/sandboxed deployments.

**Design summary**
Short written description assembled from extracted tokens using a template — no LLM call inside the server. Example output: _"Dark theme, Inter + Fraunces pairing, warm amber accent, generous whitespace, prominent single-CTA hero."_

---

## Cache

**Location:** `~/.design-inspiration-cache/` (persists across projects)

```
~/.design-inspiration-cache/
├── index/
│   ├── awwwards.json     # Listing metadata per source
│   ├── godly.json
│   └── siteinspire.json
└── sites/
    ├── {url-hash}.json   # Full analysis per site
    └── {url-hash}.png    # Screenshot
```

**Index freshness:** Aggregator indexes re-scraped if older than 24 hours. Each scraper fetches up to 50 results per source by default (configurable).

**Site analysis freshness:** Individual analyses never auto-expire by design — websites rarely redesign, and stale analysis is preferable to repeated slow Puppeteer visits. Users can pass `refresh: true` to any tool to force re-analysis of specific sites.

**Search:** In-memory keyword + tag matching against the index. No vector DB or embedding — aggregators already tag sites well (e.g. `"saas"`, `"pricing"`, `"dark"`, `"minimal"`).

---

## Aggregator Scrapers

| Source | URL | Data available |
|--------|-----|----------------|
| Awwwards | `awwwards.com/websites` | Rating, tags, title, thumbnail |
| Godly | `godly.website` | Category, title, thumbnail |
| Siteinspire | `siteinspire.com` | Style/type/subject tags, title |

**Index entry schema** (shared across all sources):
```ts
{
  id: string           // url-hash
  url: string          // site URL
  title: string
  tags: string[]       // e.g. ["saas", "dark", "minimal"]
  thumbnailUrl: string // aggregator-provided thumbnail
  rating?: number      // awwwards only
  source: "awwwards" | "godly" | "siteinspire"
  scrapedAt: number    // unix timestamp
}
```

---

## Project Setup

**Runtime:** Node.js + TypeScript
**MCP transport:** `stdio`

**Dependencies:**
- `@modelcontextprotocol/sdk` — MCP server framework
- `puppeteer` — headless browser
- `cheerio` — HTML parsing for aggregator scraping
- `zod` — tool input validation

**Claude Code config (`~/.claude/settings.json`):**
```json
{
  "mcpServers": {
    "design-inspiration": {
      "command": "node",
      "args": ["/Users/wavywahid/Documents/Projects/design-inspiration-mcp/dist/index.js"]
    }
  }
}
```

**npm publishability (future):**
```json
{
  "mcpServers": {
    "design-inspiration": {
      "command": "npx",
      "args": ["design-inspiration-mcp"]
    }
  }
}
```

**Build:** `tsc` → `dist/`. `prepare` script runs build on install.

---

## Error Handling

- Aggregator scraping failure: log warning, return cached index if available, surface error if no cache exists
- Puppeteer site visit failure (timeout, blocked): mark site as `analysis_failed` in cache with timestamp, skip on future calls unless `refresh: true`
- Tool input validation: Zod schemas on all inputs, return structured MCP errors on invalid input

---

## Testing

- Unit tests for each scraper (mock HTTP responses with fixture HTML)
- Unit tests for `analyzer.ts` design token extraction (mock Puppeteer page)
- Unit tests for `cache.ts` (TTL logic, cache hits/misses)
- Integration test: full tool call against a known stable URL (e.g. `stripe.com`)
