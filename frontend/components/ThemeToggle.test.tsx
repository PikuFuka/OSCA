import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { ThemeProvider } from '../context/ThemeContext';
import { AuthContext } from '../context/AuthContext';
import ThemeToggle from './ThemeToggle';
import { THEME_STORAGE_KEY } from '../theme/theme';
import { authAPI } from '../services/api';

vi.mock('../services/api', () => ({
  authAPI: {
    updateThemePreference: vi.fn().mockResolvedValue({ success: true }),
  },
}));

describe('ThemeProvider & ThemeToggle', () => {
  let mediaListeners: Array<(e: MediaQueryListEvent) => void> = [];
  let osPrefersDark = false;
  const originalMatchMedia = window.matchMedia;

  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    window.sessionStorage.clear();
    mediaListeners = [];
    osPrefersDark = false;
    document.documentElement.removeAttribute('data-theme');
    document.documentElement.classList.remove('dark');

    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query === '(prefers-color-scheme: dark)' ? osPrefersDark : false,
      media: query,
      onchange: null,
      addEventListener: (_type: string, cb: (e: MediaQueryListEvent) => void) => {
        if (query === '(prefers-color-scheme: dark)') mediaListeners.push(cb);
      },
      removeEventListener: (_type: string, cb: (e: MediaQueryListEvent) => void) => {
        mediaListeners = mediaListeners.filter((l) => l !== cb);
      },
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));
  });

  afterEach(() => {
    window.matchMedia = originalMatchMedia;
  });

  it('switches themes via dropdown, updates localStorage, DOM, and dispatches themechange', () => {
    const events: CustomEvent[] = [];
    const listener = (e: Event) => events.push(e as CustomEvent);
    window.addEventListener('themechange', listener);

    try {
      render(
        <ThemeProvider>
          <ThemeToggle showLabel />
        </ThemeProvider>
      );

      expect(document.documentElement.dataset.theme).toBe('light');

      // Open menu and pick Dark
      fireEvent.click(screen.getByRole('button', { name: /Change color theme/i }));
      const darkItem = screen.getByRole('menuitemradio', { name: /Dark/i });
      fireEvent.click(darkItem);

      expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');
      expect(document.documentElement.dataset.theme).toBe('dark');
      expect(document.documentElement.classList.contains('dark')).toBe(true);
      expect(events.at(-1)?.detail).toEqual({ preference: 'dark', resolvedTheme: 'dark' });

      // Open menu, choose Auto and verify schedule hour selects appear
      fireEvent.click(screen.getByRole('button', { name: /Change color theme/i }));
      fireEvent.click(screen.getByRole('menuitemradio', { name: /Auto/i }));
      expect(screen.getByLabelText(/Dark from/i)).toBeInTheDocument();
      expect(screen.getByLabelText(/Light at/i)).toBeInTheDocument();
    } finally {
      window.removeEventListener('themechange', listener);
    }
  });

  it('reacts live to OS prefers-color-scheme changes in system mode', () => {
    render(
      <ThemeProvider>
        <ThemeToggle />
      </ThemeProvider>
    );

    expect(document.documentElement.dataset.theme).toBe('light');

    act(() => {
      osPrefersDark = true;
      mediaListeners.forEach((cb) => cb({ matches: true } as MediaQueryListEvent));
    });

    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });

  it('syncs theme across tabs via the storage event', () => {
    render(
      <ThemeProvider>
        <ThemeToggle />
      </ThemeProvider>
    );

    expect(document.documentElement.dataset.theme).toBe('light');

    act(() => {
      window.dispatchEvent(
        new StorageEvent('storage', { key: THEME_STORAGE_KEY, newValue: 'dark' })
      );
    });

    expect(document.documentElement.dataset.theme).toBe('dark');
  });

  it('adopts saved DB theme_preference on login and syncs updates back to the API', () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, 'light');

    const authValue = {
      user: {
        id: '7',
        name: 'Admin',
        role: 'Admin' as const,
        barangay: 'Poblacion I',
        themePreference: 'dark' as const,
      },
      loading: false,
      isAuthenticated: true,
      login: vi.fn(),
      logout: vi.fn(),
      checkAuth: vi.fn(),
    };

    render(
      <AuthContext.Provider value={authValue}>
        <ThemeProvider>
          <ThemeToggle variant="segmented" />
        </ThemeProvider>
      </AuthContext.Provider>
    );

    // DB preference ('dark') wins over pre-existing localStorage ('light')
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');

    // User switches to Light via segmented control -> syncs to backend
    fireEvent.click(screen.getByRole('radio', { name: 'Light' }));
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(authAPI.updateThemePreference).toHaveBeenCalledWith('light');
  });

  it('preserves a theme explicitly chosen on the login screen after signing in and syncs it to the backend', () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, 'dark');

    const baseAuth = {
      loading: false,
      login: vi.fn(),
      logout: vi.fn(),
      checkAuth: vi.fn(),
    };

    const { rerender } = render(
      <AuthContext.Provider value={{ ...baseAuth, user: null, isAuthenticated: false }}>
        <ThemeProvider>
          <ThemeToggle showLabel />
        </ThemeProvider>
      </AuthContext.Provider>
    );

    // Starts on dark mode on the login screen
    expect(document.documentElement.dataset.theme).toBe('dark');

    // User explicitly switches to Light mode on the login screen
    fireEvent.click(screen.getByRole('button', { name: /Change color theme/i }));
    fireEvent.click(screen.getByRole('menuitemradio', { name: /Light/i }));
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');
    expect(authAPI.updateThemePreference).not.toHaveBeenCalled();

    // User logs in; backend returns stale DB preference ('dark')
    rerender(
      <AuthContext.Provider
        value={{
          ...baseAuth,
          isAuthenticated: true,
          user: {
            id: '7',
            name: 'Admin',
            role: 'Admin' as const,
            barangay: 'Poblacion I',
            themePreference: 'dark' as const,
          },
        }}
      >
        <ThemeProvider>
          <ThemeToggle showLabel />
        </ThemeProvider>
      </AuthContext.Provider>
    );

    // Dashboard must stay in Light mode and persist 'light' back to the API
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');
    expect(authAPI.updateThemePreference).toHaveBeenCalledWith('light');
  });
});
