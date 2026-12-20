import React, { useState, useEffect } from 'react';
import { ThemeModeProvider, ThemeMode } from '@game-of-life/ui';

/** Props for {@link ThemeProviderWrapper}. */
interface ThemeProviderWrapperProps {
  /** The content that uses the theme mode. */
  children: React.ReactNode;
}

/**
 * Provides the light or dark theme mode, saved in local storage under
 * `themeMode` and applied as the root element's `data-theme` attribute.
 * Defaults to light.
 */
export function ThemeProviderWrapper({ children }: ThemeProviderWrapperProps): React.ReactElement {
  const [mode, setMode] = useState<ThemeMode>(() => {
    const savedMode = localStorage.getItem('themeMode');
    return savedMode === 'dark' || savedMode === 'light' ? savedMode : 'light';
  });

  const toggleTheme = () => {
    setMode((prevMode) => {
      const newMode = prevMode === 'light' ? 'dark' : 'light';
      localStorage.setItem('themeMode', newMode);
      return newMode;
    });
  };

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', mode === 'dark' ? 'dark' : '');
  }, [mode]);

  return (
    <ThemeModeProvider mode={mode} toggleTheme={toggleTheme}>
      {children}
    </ThemeModeProvider>
  );
}
