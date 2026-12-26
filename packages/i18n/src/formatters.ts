/** Formats numbers, dates, times, lists and relative times for one language. */
export interface Formatters {
  /** The language code every formatter uses, such as `es`. */
  language: string;
  /**
   * Formats a number with the language's separators. Writes negative zero as 0, without a sign.
   *
   * @param value - The number to format.
   * @param options - Any `Intl.NumberFormat` options, such as a percent style.
   */
  formatNumber(value: number, options?: Intl.NumberFormatOptions): string;
  /**
   * Formats a date or time. Without options, shows the date in the medium style.
   *
   * @param value - The date, or milliseconds since the Unix epoch.
   * @param options - Any `Intl.DateTimeFormat` options. Add `timeZone` for a time tied to a
   * place, and show the zone with `timeZoneName`.
   */
  formatDate(value: Date | number, options?: Intl.DateTimeFormatOptions): string;
  /**
   * Formats a length of time relative to now, such as "5 minutes ago".
   *
   * @param value - A negative number for the past, a positive one for the future.
   * @param unit - The unit of `value`.
   * @param options - Any `Intl.RelativeTimeFormat` options. Defaults to `numeric: 'auto'`.
   */
  formatRelativeTime(
    value: number,
    unit: Intl.RelativeTimeFormatUnit,
    options?: Intl.RelativeTimeFormatOptions,
  ): string;
  /**
   * Joins items into a list with the language's conjunction, such as "A, B, and C".
   *
   * @param items - The items to join.
   * @param options - Any `Intl.ListFormat` options. Defaults to a "conjunction" list.
   */
  formatList(items: string[], options?: Intl.ListFormatOptions): string;
}

/**
 * Returns a cached `Intl` formatter, creating it on first use.
 *
 * @param cache - The cache to read and fill.
 * @param key - Identifies the language, kind and options.
 * @param create - Creates the formatter when the cache has none.
 */
function cached<T>(cache: Map<string, T>, key: string, create: () => T): T {
  const found = cache.get(key);
  if (found) return found;
  const created = create();
  cache.set(key, created);
  return created;
}

/**
 * Creates formatters that use one language through `Intl`.
 *
 * Never reads the browser's default locale, so output matches the active language. The
 * `Intl` objects are cached, because creating them is slow.
 *
 * @param language - The language code to format for, such as `es` or `en-XA`.
 * @returns The formatters.
 */
export function createFormatters(language: string): Formatters {
  const numbers = new Map<string, Intl.NumberFormat>();
  const dates = new Map<string, Intl.DateTimeFormat>();
  const relatives = new Map<string, Intl.RelativeTimeFormat>();
  const lists = new Map<string, Intl.ListFormat>();
  return {
    language,
    formatNumber: (value, options) =>
      cached(
        numbers,
        JSON.stringify(options ?? null),
        () => new Intl.NumberFormat(language, options),
      ).format(Object.is(value, -0) ? 0 : value),
    formatDate: (value, options) =>
      cached(
        dates,
        JSON.stringify(options ?? null),
        () => new Intl.DateTimeFormat(language, options ?? { dateStyle: 'medium' }),
      ).format(value),
    formatRelativeTime: (value, unit, options) =>
      cached(
        relatives,
        JSON.stringify(options ?? null),
        () => new Intl.RelativeTimeFormat(language, options ?? { numeric: 'auto' }),
      ).format(value, unit),
    formatList: (items, options) =>
      cached(
        lists,
        JSON.stringify(options ?? null),
        () => new Intl.ListFormat(language, options ?? { type: 'conjunction' }),
      ).format(items),
  };
}
