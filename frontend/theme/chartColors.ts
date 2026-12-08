import type { ResolvedTheme } from './theme';

export interface ChartTheme {
  palette: readonly string[];
  blueRamp: readonly string[];
  brand: string;
  rose: string;
  amber: string;
  purple: string;
  slate: string;
  axis: string;
  grid: string;
  cursorLine: string;
  cursorBar: string;
  refLine: string;
  dotFill: string;
}

/**
 * Pure CSS-token chart palette backed by `:root` / `:root[data-theme='dark']`
 * variables in `index.css`. Using `var(--chart-*)` directly on SVG paint
 * attributes keeps light, dark, `.force-light`, and View Transition snapshots
 * atomically in sync with zero hardcoded hex drift.
 */
const CSS_TOKEN_CHART_THEME: ChartTheme = {
  palette: [
    'var(--chart-1)',
    'var(--chart-2)',
    'var(--chart-3)',
    'var(--chart-4)',
    'var(--chart-5)',
    'var(--chart-6)',
  ],
  blueRamp: [
    'var(--chart-blue-1)',
    'var(--chart-blue-2)',
    'var(--chart-blue-3)',
    'var(--chart-blue-4)',
    'var(--chart-blue-5)',
    'var(--chart-blue-6)',
    'var(--chart-blue-7)',
    'var(--chart-blue-8)',
    'var(--chart-blue-9)',
    'var(--chart-blue-10)',
  ],
  brand: 'var(--chart-brand)',
  rose: 'var(--chart-rose)',
  amber: 'var(--chart-5)',
  purple: 'var(--chart-purple)',
  slate: 'var(--chart-slate)',
  axis: 'var(--chart-axis)',
  grid: 'var(--chart-grid)',
  cursorLine: 'var(--chart-ref)',
  cursorBar: 'var(--chart-cursor)',
  refLine: 'var(--chart-ref)',
  dotFill: 'var(--chart-dot-fill)',
};

export const getChartTheme = (_resolvedTheme?: ResolvedTheme): ChartTheme => CSS_TOKEN_CHART_THEME;

const SPARKLINE_TOKEN_MAP: Record<string, string> = {
  '#007aff': 'var(--chart-brand)',
  '#2563eb': 'var(--chart-brand)',
  '#3b82f6': 'var(--chart-1)',
  '#f59e0b': 'var(--chart-5)',
  '#a855f7': 'var(--chart-purple)',
  '#f43f5e': 'var(--chart-rose)',
  '#10b981': 'var(--chart-3)',
  '#94a3b8': 'var(--chart-slate)',
};

/**
 * Resolves sparkline colors to CSS design tokens so light and dark themes
 * always stay in sync from a single source of truth (`index.css`).
 */
export const resolveSparklineColor = (color: string, _resolvedTheme?: ResolvedTheme): string => {
  const normalized = color.trim().toLowerCase();
  if (normalized.startsWith('var(')) return color;
  return SPARKLINE_TOKEN_MAP[normalized] ?? color;
};
