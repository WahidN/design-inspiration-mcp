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
    expect(results[0].id).toBe('1');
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
