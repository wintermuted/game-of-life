/** The `localStorage` key that holds the reader's chosen language. */
export const LANGUAGE_STORAGE_KEY = 'i18nextLng';

/**
 * Saves the reader's chosen language so the next visit starts in it.
 *
 * Does nothing when storage is blocked.
 *
 * @param language - The language code to save, such as `es`.
 */
export function saveLanguageChoice(language: string): void {
  try {
    window.localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
  } catch {
    // Storage can be blocked; the choice then lasts for this visit only.
  }
}
