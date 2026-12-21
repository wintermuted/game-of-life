import type { i18n } from 'i18next';

/**
 * Keeps the `lang` and `dir` attributes of the page's root element in step with the active
 * language, so screen readers, hyphenation and right-to-left layout follow it.
 *
 * Sets both attributes now and again whenever the language changes.
 *
 * @param instance - The started i18next instance to follow.
 * @param root - The element to update. Defaults to `document.documentElement`.
 * @returns A function that stops following the language.
 */
export function syncDocumentLanguage(
  instance: i18n,
  root: HTMLElement = document.documentElement,
): () => void {
  const apply = (): void => {
    const language = instance.resolvedLanguage ?? instance.language;
    root.lang = language;
    root.dir = instance.dir(language);
  };
  apply();
  instance.on('languageChanged', apply);
  return () => instance.off('languageChanged', apply);
}
