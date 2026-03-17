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
