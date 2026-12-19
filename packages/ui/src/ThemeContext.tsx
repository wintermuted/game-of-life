import { createContext, useContext, ReactElement, ReactNode } from 'react';

/** The color scheme the interface is shown in. */
export type ThemeMode = 'light' | 'dark';

/** The theme state shared through {@link ThemeModeProvider}. */
export interface ThemeContextType {
  /** The current color scheme. */
  mode: ThemeMode;
  /** Switches between the light and dark color schemes. */
  toggleTheme: () => void;
}

/** Props for {@link ThemeModeProvider}. */
export interface ThemeModeProviderProps extends ThemeContextType {
  /** The components that can read the theme mode. */
  children: ReactNode;
}

const ThemeContext = createContext<ThemeContextType>({
  mode: 'light',
  toggleTheme: () => {},
});

/**
 * Returns the current theme mode and the function that toggles it.
 *
 * Outside a {@link ThemeModeProvider}, returns `light` and a toggle that does
 * nothing.
 */
// oxlint-disable-next-line react/only-export-components
export function useThemeMode(): ThemeContextType {
  return useContext(ThemeContext);
}

/** Provides a controlled theme mode to the components inside it. */
export function ThemeModeProvider({
  children,
  mode,
  toggleTheme,
}: ThemeModeProviderProps): ReactElement {
  return <ThemeContext.Provider value={{ mode, toggleTheme }}>{children}</ThemeContext.Provider>;
}
