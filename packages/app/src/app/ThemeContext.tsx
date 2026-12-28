import React, { useState, useEffect } from 'react';
import { ThemeModeProvider, ThemeMode } from '@game-of-life/ui';
import { THEME_STORAGE_KEY, onThemeModeReload, readSavedThemeMode } from './themeStorage';

/** Props for {@link ThemeProviderWrapper}. */
interface ThemeProviderWrapperProps {
  /** The content that uses the theme mode. */
  children: React.ReactNode;
}

/**
 * Provides the light or dark theme mode, saved in local storage under
 * `themeMode` and applied as the root element's `data-theme` attribute.
 * Defaults to light. Applies the saved mode again when a restore replaces it.
 */
export function ThemeProviderWrapper({ children }: ThemeProviderWrapperProps): React.ReactElement {
  const [mode, setMode] = useState<ThemeMode>(() => readSavedThemeMode() ?? 'light');

  const toggleTheme = () => {
    setMode((prevMode) => {
      const newMode = prevMode === 'light' ? 'dark' : 'light';
      localStorage.setItem(THEME_STORAGE_KEY, newMode);
      return newMode;
    });
  };

  useEffect(() => onThemeModeReload(() => setMode(readSavedThemeMode() ?? 'light')), []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', mode === 'dark' ? 'dark' : '');
  }, [mode]);

  return (
    <ThemeModeProvider mode={mode} toggleTheme={toggleTheme}>
      {children}
    </ThemeModeProvider>
  );
}
