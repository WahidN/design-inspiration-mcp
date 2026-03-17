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
