import type { TFunction } from 'i18next';

/** A translate function that accepts any key, for keys assembled at run time. */
type LooseTranslate = (key: string, options: { defaultValue: string }) => string;

/**
 * Translates a key that is built at run time, such as `palettes.${id}.name`,
 * and returns `fallback` when the active catalogs have no entry for it.
 *
 * Typed keys can't check a key assembled from data, so use this only for
 * labels of data-driven items, and keep the key family in the English
 * catalog. The fallback is the English text shipped with the data, or text
 * the user typed.
 *
 * @param t - The translate function from `useTranslation`.
 * @param key - The full key, including the namespace separator if any.
 * @param fallback - The text to return when the key has no translation.
 */
export function translateOrDefault(t: TFunction, key: string, fallback: string): string {
  return (t as unknown as LooseTranslate)(key, { defaultValue: fallback });
}
