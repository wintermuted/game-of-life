import type { ThemeMode } from '@game-of-life/ui';

/** The `localStorage` key of the theme mode, `light` or `dark`. */
export const THEME_STORAGE_KEY = 'themeMode';

/** The window event that makes the theme provider read the saved theme mode again. */
const THEME_RELOAD_EVENT = 'gol:theme-reload';

/** Returns the theme mode saved in `localStorage`, or `undefined` if none is saved or storage is blocked. */
export function readSavedThemeMode(): ThemeMode | undefined {
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    return saved === 'dark' || saved === 'light' ? saved : undefined;
  } catch {
    return undefined;
  }
}

/** Makes the theme provider apply the saved theme mode again, such as after a restore replaced it. */
export function reloadThemeMode(): void {
  window.dispatchEvent(new Event(THEME_RELOAD_EVENT));
}

/**
 * Calls `listener` each time {@link reloadThemeMode} runs.
 *
 * @param listener - Called when the saved theme mode should be applied again.
 * @returns A function that stops the calls.
 */
export function onThemeModeReload(listener: () => void): () => void {
  window.addEventListener(THEME_RELOAD_EVENT, listener);
  return () => window.removeEventListener(THEME_RELOAD_EVENT, listener);
}
