// src/analyzer.ts
import puppeteer from 'puppeteer';
import type { ColorPalette, FontPairing, SpacingScale, ComponentType, SiteAnalysis } from './types.js';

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
  if (hex.length < 7) return false;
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

export async function analyzeSite(url: string, screenshotPath: string): Promise<SiteAnalysis> {
  const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox'] });
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });
    await page.goto(url, { waitUntil: 'networkidle2', timeout: 30000 });

    const rawColors = await page.evaluate(() => {
      const colors: string[] = [];
      document.querySelectorAll('*').forEach(el => {
        const s = window.getComputedStyle(el);
        ['color', 'background-color', 'border-color'].forEach(prop => {
          const val = s.getPropertyValue(prop);
          if (val && val !== 'rgba(0, 0, 0, 0)' && val !== 'transparent') colors.push(val);
        });
      });
      return colors;
    });

    const hexColors = rawColors.map(rgbToHex).filter(Boolean) as string[];

    const headingFonts = await page.evaluate(() =>
      Array.from(document.querySelectorAll('h1,h2,h3'))
        .map(el => window.getComputedStyle(el).fontFamily)
    );
    const bodyFonts = await page.evaluate(() =>
      Array.from(document.querySelectorAll('p,li,span'))
        .map(el => window.getComputedStyle(el).fontFamily)
        .slice(0, 10)
    );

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

    const classNames = await page.evaluate(() =>
      Array.from(document.querySelectorAll('[class]'))
        .map(el => el.className)
        .filter(c => typeof c === 'string')
    );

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
