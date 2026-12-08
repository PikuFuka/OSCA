import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AuthContext } from './AuthContext';
import { authAPI } from '../services/api';
import {
  DEFAULT_THEME_PREFERENCE,
  DEFAULT_THEME_SCHEDULE,
  ResolvedTheme,
  THEME_SCHEDULE_STORAGE_KEY,
  THEME_STORAGE_KEY,
  ThemePreference,
  ThemeSchedule,
  applyThemeToDocument,
  dispatchThemeChange,
  isValidThemePreference,
  msUntilNextScheduleBoundary,
  normalizeSchedule,
  readStoredPreference,
  readStoredSchedule,
  resolveTheme,
  writeStoredPreference,
  writeStoredSchedule,
} from '../theme/theme';

export interface ThemeContextValue {
  preference: ThemePreference;
  resolvedTheme: ResolvedTheme;
  schedule: ThemeSchedule;
  setPreference: (preference: ThemePreference) => void;
  setSchedule: (schedule: ThemeSchedule) => void;
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

const PRE_LOGIN_THEME_OVERRIDE_KEY = 'theme-prelogin-override';

const readPreLoginOverride = (): ThemePreference | null => {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(PRE_LOGIN_THEME_OVERRIDE_KEY);
    return isValidThemePreference(raw) ? raw : null;
  } catch {
    return null;
  }
};

const writePreLoginOverride = (preference: ThemePreference | null): void => {
  if (typeof window === 'undefined') return;
  try {
    if (preference) {
      window.sessionStorage.setItem(PRE_LOGIN_THEME_OVERRIDE_KEY, preference);
    } else {
      window.sessionStorage.removeItem(PRE_LOGIN_THEME_OVERRIDE_KEY);
    }
  } catch {
    // Ignore storage quota or private-mode errors
  }
};

/**
 * Provides adaptive Light / Dark / System / Auto (schedule) theme state.
 *
 * - Applies localStorage instantly on load (matching the <head> script).
 * - Syncs with OS `prefers-color-scheme` and scheduled dark hours live.
 * - Syncs across open browser tabs via the `storage` event.
 * - On login, preserves any theme explicitly chosen on the login screen (and
 *   persists it to the API); otherwise adopts the user's saved database
 *   `themePreference`.
 */
export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Optional read of AuthContext so ThemeProvider also works cleanly in isolated unit tests.
  const auth = useContext(AuthContext);
  const user = auth?.user ?? null;

  const [preference, setPreferenceState] = useState<ThemePreference>(() => readStoredPreference());
  const [schedule, setScheduleState] = useState<ThemeSchedule>(() => readStoredSchedule());
  const [resolvedTheme, setResolvedTheme] = useState<ResolvedTheme>(() =>
    resolveTheme(readStoredPreference(), readStoredSchedule())
  );

  const hasMountedRef = useRef(false);
  const lastSyncedUserKeyRef = useRef<string | null>(null);
  const preLoginPreferenceRef = useRef<ThemePreference | null>(readPreLoginOverride());

  const applyAndNotify = useCallback(
    (nextPref: ThemePreference, nextSchedule: ThemeSchedule, animate: boolean) => {
      const nextResolved = resolveTheme(nextPref, nextSchedule);
      setResolvedTheme(nextResolved);
      applyThemeToDocument(nextResolved, { animate });
      dispatchThemeChange(nextPref, nextResolved);
    },
    []
  );

  // Sync DOM whenever preference or schedule changes.
  useEffect(() => {
    const animate = hasMountedRef.current;
    hasMountedRef.current = true;
    applyAndNotify(preference, schedule, animate);
  }, [preference, schedule, applyAndNotify]);

  // Live OS prefers-color-scheme listener when preference === 'system'.
  useEffect(() => {
    if (
      preference !== 'system' ||
      typeof window === 'undefined' ||
      typeof window.matchMedia !== 'function'
    ) {
      return;
    }

    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = () => applyAndNotify('system', schedule, true);

    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', handleChange);
      return () => mq.removeEventListener('change', handleChange);
    }
    mq.addListener(handleChange);
    return () => mq.removeListener(handleChange);
  }, [preference, schedule, applyAndNotify]);

  // Schedule timer when preference === 'auto' (dark 6:00 PM - 6:00 AM by default).
  useEffect(() => {
    if (preference !== 'auto' || typeof window === 'undefined') return;

    let timerId: number | null = null;
    const armTimer = () => {
      const delay = msUntilNextScheduleBoundary(schedule);
      timerId = window.setTimeout(() => {
        applyAndNotify('auto', schedule, true);
        armTimer();
      }, delay);
    };

    armTimer();
    return () => {
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [preference, schedule, applyAndNotify]);

  // Multi-tab sync via the `storage` event.
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleStorage = (event: StorageEvent) => {
      if (event.key === THEME_STORAGE_KEY && event.newValue !== null) {
        const nextPref = isValidThemePreference(event.newValue)
          ? event.newValue
          : DEFAULT_THEME_PREFERENCE;
        setPreferenceState(nextPref);
      } else if (event.key === THEME_SCHEDULE_STORAGE_KEY && event.newValue !== null) {
        try {
          setScheduleState(normalizeSchedule(JSON.parse(event.newValue)));
        } catch {
          setScheduleState({ ...DEFAULT_THEME_SCHEDULE });
        }
      }
    };

    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  // On login / account switch:
  // - If the user explicitly changed the theme while signed out (e.g. on Login),
  //   keep that choice and persist it to the backend so the dashboard matches.
  // - Otherwise adopt the account's saved database `themePreference`.
  useEffect(() => {
    if (!user) {
      lastSyncedUserKeyRef.current = null;
      return;
    }

    const userKey = `${user.role}:${user.id}`;
    if (lastSyncedUserKeyRef.current === userKey) return;
    lastSyncedUserKeyRef.current = userKey;

    const preLoginChoice = preLoginPreferenceRef.current ?? readPreLoginOverride();
    if (preLoginChoice) {
      preLoginPreferenceRef.current = null;
      writePreLoginOverride(null);
      writeStoredPreference(preLoginChoice);
      setPreferenceState(preLoginChoice);

      if (
        user.themePreference !== preLoginChoice &&
        typeof authAPI.updateThemePreference === 'function'
      ) {
        void authAPI.updateThemePreference(preLoginChoice).catch(() => {
          // Keep override pending so the next load retries syncing instead of
          // reverting the user's choice to a stale DB value.
          preLoginPreferenceRef.current = preLoginChoice;
          writePreLoginOverride(preLoginChoice);
        });
      }
      return;
    }

    if (isValidThemePreference(user.themePreference)) {
      writeStoredPreference(user.themePreference);
      setPreferenceState(user.themePreference);
    }
  }, [user]);

  const setPreference = useCallback(
    (next: ThemePreference) => {
      if (!isValidThemePreference(next)) return;
      writeStoredPreference(next);
      setPreferenceState(next);

      // Persist to the backend in the background when signed in, or record
      // the pre-login choice so login doesn't clobber it with stale DB state.
      if (user) {
        preLoginPreferenceRef.current = null;
        writePreLoginOverride(null);
        if (typeof authAPI.updateThemePreference === 'function') {
          void authAPI.updateThemePreference(next).catch(() => {
            // Preserve the unsynced choice across reloads until the API accepts it.
            preLoginPreferenceRef.current = next;
            writePreLoginOverride(next);
          });
        }
      } else {
        preLoginPreferenceRef.current = next;
        writePreLoginOverride(next);
      }
    },
    [user]
  );

  const setSchedule = useCallback((next: ThemeSchedule) => {
    const normalized = normalizeSchedule(next);
    writeStoredSchedule(normalized);
    setScheduleState(normalized);
  }, []);

  const value = useMemo<ThemeContextValue>(
    () => ({
      preference,
      resolvedTheme,
      schedule,
      setPreference,
      setSchedule,
    }),
    [preference, resolvedTheme, schedule, setPreference, setSchedule]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};

export const useTheme = (): ThemeContextValue => {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    // Graceful fallback when a component is rendered outside ThemeProvider (e.g. unit tests).
    const fallbackPref = readStoredPreference();
    const fallbackSchedule = readStoredSchedule();
    return {
      preference: fallbackPref,
      resolvedTheme: resolveTheme(fallbackPref, fallbackSchedule),
      schedule: fallbackSchedule,
      setPreference: (next) => {
        writeStoredPreference(next);
        applyThemeToDocument(resolveTheme(next, fallbackSchedule), { animate: true });
        dispatchThemeChange(next, resolveTheme(next, fallbackSchedule));
      },
      setSchedule: (next) => writeStoredSchedule(next),
    };
  }
  return ctx;
};
