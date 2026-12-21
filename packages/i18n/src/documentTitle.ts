import type { i18n } from 'i18next';

/** An instance whose `t` accepts any key, because this package has no catalog to type keys. */
type LooseInstance = {
  /** Returns the message for the key in the active language. */
  t: (key: string) => string;
};

/**
 * Keeps the page title in the active language, since the HTML file can only hold one.
 *
 * Sets the title now and again whenever the language changes. The key isn't type-checked here,
 * so pass a key from the app's English catalog.
 *
 * @param instance - The started i18next instance to follow.
 * @param key - The catalog key of the title message.
 * @param target - The document to update. Defaults to the page's document.
 * @returns A function that stops following the language.
 */
export function syncDocumentTitle(
  instance: i18n,
  key: string,
  target: Document = document,
): () => void {
  const apply = (): void => {
    target.title = (instance as unknown as LooseInstance).t(key);
  };
  apply();
  instance.on('languageChanged', apply);
  return () => instance.off('languageChanged', apply);
}
