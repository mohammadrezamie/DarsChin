/** Explicit day and night preference shared by every route. */
import { brandIdentity } from '../brand/brand-identity';
import React, { createContext, useContext, useLayoutEffect, useState } from 'react';

export type ThemeMode = 'light' | 'dark';

interface ThemeContextType {
  theme: ThemeMode;
  resolvedTheme: 'light' | 'dark';
  isDark: boolean;
  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
}

const THEME_STORAGE_KEY = 'darschyn_theme_mode';
const manualTheme = (saved: string | null): ThemeMode => saved === 'dark' ? 'dark' : 'light';

const ThemeContext = createContext<ThemeContextType>({
  theme: 'light',
  resolvedTheme: 'light',
  isDark: false,
  setTheme: () => {},
  toggleTheme: () => {},
});

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [theme, setThemeState] = useState<ThemeMode>(() => {
    try {
      return manualTheme(window.localStorage.getItem(THEME_STORAGE_KEY));
    } catch {
      return 'light';
    }
  });

  useLayoutEffect(() => {
    const isDark = theme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', isDark ? brandIdentity.dark : brandIdentity.light);
    document.querySelector('meta[name="color-scheme"]')?.setAttribute('content', theme);
  }, [theme]);

  useLayoutEffect(() => {
    let storage: Storage;
    try {
      storage = window.localStorage;
    } catch {
      return;
    }
    const readPreference = () => {
      // Read the latest value, not an older event queued before a newer change.
      try { setThemeState(manualTheme(storage.getItem(THEME_STORAGE_KEY))); }
      catch { /* A local choice stays usable when storage is disabled. */ }
    };
    const sync = (event: StorageEvent) => {
      if (event.storageArea === storage && (event.key === THEME_STORAGE_KEY || event.key === null)) readPreference();
    };
    window.addEventListener('storage', sync);
    readPreference();
    return () => window.removeEventListener('storage', sync);
  }, []);

  const setTheme = (newTheme: ThemeMode) => {
    setThemeState(newTheme);
    try { window.localStorage.setItem(THEME_STORAGE_KEY, newTheme); }
    catch { /* Browser storage blocked; theme still changes for this session. */ }
  };

  const toggleTheme = () => {
    const nextMode: ThemeMode = theme === 'dark' ? 'light' : 'dark';
    setTheme(nextMode);
  };

  return (
    <ThemeContext.Provider
      value={{
        theme,
        resolvedTheme: theme,
        isDark: theme === 'dark',
        setTheme,
        toggleTheme,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = () => useContext(ThemeContext);
