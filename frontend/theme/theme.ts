/**
 * Centralized theme resolution, persistence, and DOM application.
 *
 * Keeps all dark-mode state logic in one place so the inline <head> bootstrap
 * script, React ThemeContext, charts, and multi-tab sync stay consistent.
 */

export type ThemePreference = 'light' | 'dark' | 'system' | 'auto';
export type ResolvedTheme = 'light' | 'dark';

export interface ThemeSchedule {
  /** Local 24-hour clock hour (0-23) when dark mode begins. Default: 18 (6:00 PM). */
  darkStartHour: number;
  /** Local 24-hour clock hour (0-23) when light mode resumes. Default: 6 (6:00 AM). */
  darkEndHour: number;
}

export const THEME_STORAGE_KEY = 'theme-preference';
export const THEME_SCHEDULE_STORAGE_KEY = 'theme-schedule';
export const DEFAULT_THEME_PREFERENCE: ThemePreference = 'system';
export const DEFAULT_THEME_SCHEDULE: ThemeSchedule = {
  darkStartHour: 18,
  darkEndHour: 6,
};

export const THEME_META_COLORS: Record<ResolvedTheme, string> = {
  light: '#f3f5f9',
  dark: '#0f1115',
};

export const THEME_SWITCH_DURATION_MS = 320;

const VALID_PREFERENCES = new Set<string>(['light', 'dark', 'system', 'auto']);

export const isValidThemePreference = (value: unknown): value is ThemePreference =>
  typeof value === 'string' && VALID_PREFERENCES.has(value);

export const normalizeHour = (value: unknown, fallback: number): number => {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  const rounded = Math.floor(num);
  return ((rounded % 24) + 24) % 24;
};

export const normalizeSchedule = (raw: Partial<ThemeSchedule> | null | undefined): ThemeSchedule => ({
  darkStartHour: normalizeHour(raw?.darkStartHour, DEFAULT_THEME_SCHEDULE.darkStartHour),
  darkEndHour: normalizeHour(raw?.darkEndHour, DEFAULT_THEME_SCHEDULE.darkEndHour),
});

export const readStoredPreference = (): ThemePreference => {
  if (typeof window === 'undefined') return DEFAULT_THEME_PREFERENCE;
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
    return isValidThemePreference(raw) ? raw : DEFAULT_THEME_PREFERENCE;
  } catch {
    return DEFAULT_THEME_PREFERENCE;
  }
};

export const writeStoredPreference = (preference: ThemePreference): void => {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, preference);
  } catch {
    // Ignore storage quota or private-mode errors
  }
};

export const readStoredSchedule = (): ThemeSchedule => {
  if (typeof window === 'undefined') return { ...DEFAULT_THEME_SCHEDULE };
  try {
    const raw = window.localStorage.getItem(THEME_SCHEDULE_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_THEME_SCHEDULE };
    const parsed = JSON.parse(raw);
    return normalizeSchedule(parsed);
  } catch {
    return { ...DEFAULT_THEME_SCHEDULE };
  }
};

export const writeStoredSchedule = (schedule: ThemeSchedule): void => {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      THEME_SCHEDULE_STORAGE_KEY,
      JSON.stringify(normalizeSchedule(schedule))
    );
  } catch {
    // Ignore storage errors
  }
};

export const getSystemTheme = (): ResolvedTheme => {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return 'light';
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
};

/**
 * Returns true if `now` falls inside the configured dark schedule window.
 * Supports overnight ranges (e.g. 18 -> 6) and same-day ranges (e.g. 12 -> 16).
 */
export const isDarkBySchedule = (
  schedule: ThemeSchedule = DEFAULT_THEME_SCHEDULE,
  now: Date = new Date()
): boolean => {
  const hour = now.getHours();
  const { darkStartHour, darkEndHour } = normalizeSchedule(schedule);
  if (darkStartHour === darkEndHour) return false;
  if (darkStartHour > darkEndHour) {
    return hour >= darkStartHour || hour < darkEndHour;
  }
  return hour >= darkStartHour && hour < darkEndHour;
};

export const resolveTheme = (
  preference: ThemePreference,
  schedule: ThemeSchedule = DEFAULT_THEME_SCHEDULE,
  now: Date = new Date()
): ResolvedTheme => {
  if (preference === 'dark') return 'dark';
  if (preference === 'light') return 'light';
  if (preference === 'auto') return isDarkBySchedule(schedule, now) ? 'dark' : 'light';
  return getSystemTheme();
};

/**
 * Computes milliseconds until the next scheduled dark/light boundary so
 * auto-schedule mode updates on time without polling every second.
 */
export const msUntilNextScheduleBoundary = (
  schedule: ThemeSchedule = DEFAULT_THEME_SCHEDULE,
  now: Date = new Date()
): number => {
  const { darkStartHour, darkEndHour } = normalizeSchedule(schedule);
  if (darkStartHour === darkEndHour) return 60 * 60 * 1000;

  const candidates = [darkStartHour, darkEndHour].map((targetHour) => {
    const next = new Date(now.getTime());
    next.setHours(targetHour, 0, 0, 250);
    if (next.getTime() <= now.getTime()) {
      next.setDate(next.getDate() + 1);
    }
    return next.getTime() - now.getTime();
  });

  return Math.max(1000, Math.min(...candidates));
};

let switchAnimationTimer: number | null = null;

const prefersReducedMotion = (): boolean =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Applies the resolved theme to <html>, updates color-scheme and <meta name="theme-color">,
 * and runs an atomic GPU cross-dissolve (View Transitions API with element-level
 * transitions suppressed during the 1-frame commit so tables, headers, borders, and
 * text all fade in exact lockstep). Respects prefers-reduced-motion.
 */
export const applyThemeToDocument = (
  resolved: ResolvedTheme,
  options: { animate?: boolean } = {}
): void => {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const current = root.dataset.theme;

  const commit = () => {
    root.dataset.theme = resolved;
    root.classList.toggle('dark', resolved === 'dark');
    root.style.colorScheme = resolved;

    let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.name = 'theme-color';
      document.head.appendChild(meta);
    }
    meta.content = THEME_META_COLORS[resolved];
  };

  const cleanupNoTransitions = () => {
    root.classList.remove('theme-no-transitions');
    if (switchAnimationTimer !== null) {
      window.clearTimeout(switchAnimationTimer);
      switchAnimationTimer = null;
    }
  };

  const commitAtomically = () => {
    // Suppress per-element `transition-colors` for the commit frame so elements
    // without transitions (canvas, thead) and elements with transitions (cards,
    // borders, text, rows) never desynchronize.
    root.classList.add('theme-no-transitions');
    commit();
    void root.offsetHeight;
  };

  const shouldRunTransition =
    Boolean(options.animate) &&
    Boolean(current) &&
    current !== resolved &&
    !prefersReducedMotion();

  if (!shouldRunTransition) {
    commitAtomically();
    cleanupNoTransitions();
    return;
  }

  const docWithVT = document as Document & {
    startViewTransition?: (callback: () => void) => { finished: Promise<void> };
  };

  if (
    typeof docWithVT.startViewTransition === 'function' &&
    document.visibilityState === 'visible'
  ) {
    try {
      const vt = docWithVT.startViewTransition(() => {
        commitAtomically();
      });
      if (switchAnimationTimer !== null) {
        window.clearTimeout(switchAnimationTimer);
      }
      switchAnimationTimer = window.setTimeout(
        cleanupNoTransitions,
        THEME_SWITCH_DURATION_MS + 120
      );
      if (vt && vt.finished && typeof vt.finished.finally === 'function') {
        vt.finished.finally(cleanupNoTransitions).catch(() => {});
      }
      return;
    } catch {
      // Fall through to atomic instant switch
    }
  }

  // Fallback for browsers without View Transitions: clean atomic switch (zero desync).
  commitAtomically();
  cleanupNoTransitions();
};

export interface ThemeChangeDetail {
  preference: ThemePreference;
  resolvedTheme: ResolvedTheme;
}

export const dispatchThemeChange = (
  preference: ThemePreference,
  resolvedTheme: ResolvedTheme
): void => {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent<ThemeChangeDetail>('themechange', {
      detail: { preference, resolvedTheme },
    })
  );
};

export const formatHourLabel = (hour: number): string => {
  const normalized = normalizeHour(hour, 0);
  const suffix = normalized >= 12 ? 'PM' : 'AM';
  const h12 = normalized % 12 === 0 ? 12 : normalized % 12;
  return `${h12}:00 ${suffix}`;
};
