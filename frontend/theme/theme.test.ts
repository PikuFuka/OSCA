import { describe, it, expect, beforeEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_THEME_SCHEDULE,
  THEME_META_COLORS,
  applyThemeToDocument,
  isDarkBySchedule,
  msUntilNextScheduleBoundary,
  resolveTheme,
} from './theme';
import { __test as paletteTest } from './palette.js';
import { getChartTheme, resolveSparklineColor } from './chartColors';

const relativeLuminance = (r: number, g: number, b: number): number => {
  const [rs, gs, bs] = [r, g, b].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * rs + 0.7152 * gs + 0.0722 * bs;
};

const contrastRatio = (rgbA: [number, number, number], rgbB: [number, number, number]): number => {
  const l1 = relativeLuminance(...rgbA);
  const l2 = relativeLuminance(...rgbB);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
};

const parseRgb = (channels: string): [number, number, number] => {
  const parts = channels.trim().split(/\s+/).map(Number);
  return [parts[0], parts[1], parts[2]];
};

describe('theme utilities', () => {
  beforeEach(() => {
    document.documentElement.removeAttribute('data-theme');
    document.documentElement.classList.remove('dark', 'theme-no-transitions');
    document.head.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.remove());
  });

  it('resolves light, dark, and scheduled auto modes correctly', () => {
    expect(resolveTheme('light')).toBe('light');
    expect(resolveTheme('dark')).toBe('dark');

    // Default schedule: dark 18:00 -> 06:00
    expect(isDarkBySchedule(DEFAULT_THEME_SCHEDULE, new Date(2026, 0, 1, 20, 0))).toBe(true);
    expect(isDarkBySchedule(DEFAULT_THEME_SCHEDULE, new Date(2026, 0, 1, 5, 59))).toBe(true);
    expect(isDarkBySchedule(DEFAULT_THEME_SCHEDULE, new Date(2026, 0, 1, 6, 0))).toBe(false);
    expect(isDarkBySchedule(DEFAULT_THEME_SCHEDULE, new Date(2026, 0, 1, 14, 0))).toBe(false);

    // Custom same-day schedule: 12:00 -> 15:00
    expect(isDarkBySchedule({ darkStartHour: 12, darkEndHour: 15 }, new Date(2026, 0, 1, 13, 0))).toBe(true);
    expect(isDarkBySchedule({ darkStartHour: 12, darkEndHour: 15 }, new Date(2026, 0, 1, 16, 0))).toBe(false);
  });

  it('computes milliseconds until the next schedule boundary accurately', () => {
    const at5pm = new Date(2026, 0, 1, 17, 0, 0, 0);
    const ms = msUntilNextScheduleBoundary({ darkStartHour: 18, darkEndHour: 6 }, at5pm);
    expect(ms).toBeGreaterThanOrEqual(3600 * 1000);
    expect(ms).toBeLessThanOrEqual(3600 * 1000 + 500);
  });

  it('applies data-theme, .dark class, color-scheme, and meta theme-color', () => {
    applyThemeToDocument('dark');
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(document.documentElement.style.colorScheme).toBe('dark');
    const meta = document.head.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    expect(meta?.content).toBe(THEME_META_COLORS.dark);

    applyThemeToDocument('light');
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(document.documentElement.style.colorScheme).toBe('light');
    expect(meta?.content).toBe(THEME_META_COLORS.light);
  });

  it('respects prefers-reduced-motion when animating switches', () => {
    applyThemeToDocument('light');
    const originalMatchMedia = window.matchMedia;
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query === '(prefers-reduced-motion: reduce)',
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
      onchange: null,
    }));

    try {
      applyThemeToDocument('dark', { animate: true });
      expect(document.documentElement.classList.contains('theme-no-transitions')).toBe(false);
    } finally {
      window.matchMedia = originalMatchMedia;
    }
  });

  it('suppresses per-element transitions during View Transition commit and cleans up after finish', async () => {
    applyThemeToDocument('light');
    let resolveFinished!: () => void;
    const finished = new Promise<void>((res) => {
      resolveFinished = res;
    });
    const vtSpy = vi.fn((cb: () => void) => {
      cb();
      return { finished };
    });
    (document as any).startViewTransition = vtSpy;

    try {
      applyThemeToDocument('dark', { animate: true });
      expect(vtSpy).toHaveBeenCalledTimes(1);
      expect(document.documentElement.dataset.theme).toBe('dark');
      // Suppressed during transition so no partial color transitions leak into snapshot
      expect(document.documentElement.classList.contains('theme-no-transitions')).toBe(true);

      resolveFinished();
      await finished;
      await Promise.resolve();
      expect(document.documentElement.classList.contains('theme-no-transitions')).toBe(false);
    } finally {
      delete (document as any).startViewTransition;
    }
  });
});

describe('WCAG AA palette contrast checks', () => {
  it('meets WCAG AA (>= 4.5:1) for light and dark body text, muted text, and primary buttons', () => {
    // Core semantic tokens from index.css
    const lightBg: [number, number, number] = [243, 245, 249];
    const lightSurface: [number, number, number] = [255, 255, 255];
    const lightSearchBg: [number, number, number] = [248, 250, 252];
    const lightActiveNavBg: [number, number, number] = [229, 242, 255]; // #007aff @ 10% over #ffffff
    const lightText: [number, number, number] = [15, 23, 42];
    const lightMuted: [number, number, number] = [71, 85, 105];
    const lightTertiary: [number, number, number] = [100, 116, 139];
    const lightPrimary: [number, number, number] = [0, 102, 214];
    const lightHeatmapDenseBg: [number, number, number] = [29, 78, 216]; // blue-700 #1d4ed8
    const lightHeatmapMidBg: [number, number, number] = [37, 99, 235]; // blue-600 #2563eb
    const lightHeatmapSubtext: [number, number, number] = [239, 246, 255]; // blue-50 #eff6ff
    const lightMortalityAccent: [number, number, number] = [225, 29, 72]; // rose-600 #e11d48
    const white: [number, number, number] = [255, 255, 255];

    expect(contrastRatio(lightText, lightBg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(lightText, lightSurface)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(lightMuted, lightBg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(lightMuted, lightSurface)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(lightTertiary, lightSurface)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(lightTertiary, lightSearchBg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(lightPrimary, lightActiveNavBg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(white, lightPrimary)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(white, lightHeatmapDenseBg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(lightHeatmapSubtext, lightHeatmapDenseBg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(white, lightHeatmapMidBg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(lightHeatmapSubtext, lightHeatmapMidBg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(lightMortalityAccent, lightSurface)).toBeGreaterThanOrEqual(4.5);

    const darkBg: [number, number, number] = [15, 17, 21];
    const darkSurface: [number, number, number] = [22, 26, 33];
    const darkElevated: [number, number, number] = [30, 35, 44];
    const darkText: [number, number, number] = [230, 232, 236];
    const darkMuted: [number, number, number] = [154, 163, 175];
    const darkPrimaryBg: [number, number, number] = [47, 111, 214];
    const darkPrimaryContrast: [number, number, number] = [248, 250, 252];

    expect(contrastRatio(darkText, darkBg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(darkText, darkSurface)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(darkText, darkElevated)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(darkMuted, darkBg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(darkMuted, darkSurface)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(darkMuted, darkElevated)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(darkPrimaryContrast, darkPrimaryBg)).toBeGreaterThanOrEqual(4.5);

    // Role-aware Tailwind dark palette checks
    const darkSlateFg900 = parseRgb(paletteTest.darkVars['--c-slate-900-fg']);
    const darkSlateFg600 = parseRgb(paletteTest.darkVars['--c-slate-600-fg']);
    const darkBlueFg700 = parseRgb(paletteTest.darkVars['--c-blue-700-fg']);
    const darkPrimaryFg = parseRgb(paletteTest.darkVars['--c-primary-fg']);
    const darkWhiteBg = parseRgb(paletteTest.darkVars['--c-white-bg']);

    expect(contrastRatio(darkSlateFg900, darkWhiteBg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(darkSlateFg600, darkWhiteBg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(darkBlueFg700, darkWhiteBg)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(darkPrimaryFg, darkWhiteBg)).toBeGreaterThanOrEqual(4.5);
  });

  it('keeps dark.css and index.css dark-mode rules in sync for floating header and textboxes', () => {
    const darkCss = readFileSync(path.resolve(__dirname, 'dark.css'), 'utf8');
    const indexCss = readFileSync(path.resolve(__dirname, '..', 'index.css'), 'utf8');

    // Header & textbox dark-mode utility overrides must be present in dark.css
    expect(darkCss).toContain('.bg-slate-50');
    expect(darkCss).toContain('.dark\\:bg-canvas\\/75');
    expect(darkCss).toContain('.dark\\:bg-surface-elevated');
    expect(darkCss).toContain('.focus\\:bg-white:focus');
    expect(darkCss).toContain('.focus-within\\:bg-white:focus-within');
    expect(darkCss).toContain('.dark\\:placeholder\\:text-slate-400');

    // Global selection, autofill, and ios-input contrast safeguards in index.css
    expect(indexCss).toContain(":root[data-theme='dark'] input::selection");
    expect(indexCss).toContain(':-webkit-autofill');
    expect(indexCss).toContain(":root[data-theme='dark'] .ios-input:focus");
  });

  it('overrides light and neutral Tailwind shadow-* utilities to dark shadows in dark.css without affecting force-light', () => {
    const darkCss = readFileSync(path.resolve(__dirname, 'dark.css'), 'utf8');

    // Light pastel & neutral shadows must map to grounded black shadows (never bright white glows)
    expect(darkCss).toMatch(/\.shadow-slate-200:not\(:where\([^)]*\.force-light[^)]*\)\)\s*\{\s*--tw-shadow-color:\s*rgb\(0 0 0 \/ 0\.42\);/);
    expect(darkCss).toMatch(/\.shadow-blue-100:not\(:where\([^)]*\.force-light[^)]*\)\)\s*\{\s*--tw-shadow-color:\s*rgb\(0 0 0 \/ 0\.42\);/);
    expect(darkCss).toMatch(/\.shadow-emerald-100:not\(:where\([^)]*\.force-light[^)]*\)\)\s*\{\s*--tw-shadow-color:\s*rgb\(0 0 0 \/ 0\.42\);/);
    expect(darkCss).toMatch(/\.shadow-amber-100:not\(:where\([^)]*\.force-light[^)]*\)\)\s*\{\s*--tw-shadow-color:\s*rgb\(0 0 0 \/ 0\.42\);/);
    expect(darkCss).toMatch(/\.shadow-slate-900\\\/15:not\(:where\([^)]*\.force-light[^)]*\)\)\s*\{\s*--tw-shadow-color:\s*rgb\(0 0 0 \/ 0\.42\);/);
    expect(darkCss).toMatch(/\.shadow-slate-900\\\/10:not\(:where\([^)]*\.force-light[^)]*\)\)\s*\{\s*--tw-shadow-color:\s*rgb\(0 0 0 \/ 0\.42\);/);
  });

  it('defines light-mode surface, shadow, and chart-1..6 tokens in index.css for both themes', () => {
    const indexCss = readFileSync(path.resolve(__dirname, '..', 'index.css'), 'utf8');
    expect(indexCss).toContain('--bg: 243 245 249;');
    expect(indexCss).toContain('--surface-shadow: 0 1px 2px rgba(15, 23, 42, 0.06);');
    expect(indexCss).toContain('--sparkline-fill-start: 0.44;');
    for (let i = 1; i <= 6; i++) {
      expect(indexCss).toContain(`--chart-${i}:`);
    }
    expect(indexCss).toContain('--chart-blue-1:');
    expect(indexCss).toContain('--chart-blue-10:');

    const chartTheme = getChartTheme('light');
    expect(chartTheme.palette).toEqual([
      'var(--chart-1)',
      'var(--chart-2)',
      'var(--chart-3)',
      'var(--chart-4)',
      'var(--chart-5)',
      'var(--chart-6)',
    ]);
    expect(chartTheme.blueRamp[0]).toBe('var(--chart-blue-1)');
    expect(chartTheme.blueRamp[9]).toBe('var(--chart-blue-10)');
    expect(chartTheme.axis).toBe('var(--chart-axis)');
    expect(resolveSparklineColor('#007aff', 'light')).toBe('var(--chart-brand)');
    expect(resolveSparklineColor('#f59e0b', 'dark')).toBe('var(--chart-5)');
  });
});
