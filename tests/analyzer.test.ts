// tests/analyzer.test.ts
import { describe, it, expect } from 'vitest';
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
    expect(summary).toContain('Dark');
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
