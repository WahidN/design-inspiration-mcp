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
  failedAt?: number;        // unix ms
}

export type SectionFilter = 'hero' | 'pricing' | 'footer' | 'nav' | 'full-page';
export type MoodFilter = 'dark' | 'light' | 'warm' | 'cool' | 'minimal';
export type PatternType = 'hero' | 'pricing' | 'navbar' | 'cta' | 'footer' | 'cards';
