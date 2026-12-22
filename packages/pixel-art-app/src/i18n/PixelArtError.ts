import enErrors from './locales/enErrors';

/** The shape of the English `errors` catalog. */
type ErrorCatalog = typeof enErrors;
/** A catalog key without its `_one` or `_other` plural suffix. */
type PluralBase<Key extends string> = Key extends `${infer Base}_${'one' | 'other'}` ? Base : Key;

/** The id of an error message in the `errors` catalog, without any plural suffix. */
export type ErrorKey = PluralBase<keyof ErrorCatalog & string>;

/** The values an error message fills in. A number named `count` also picks the plural form. */
export type ErrorValues = Readonly<Record<string, string | number>>;

const pluralRules = new Intl.PluralRules('en');
const numberFormat = new Intl.NumberFormat('en');

/**
 * Returns whether a string, such as a key received from the canvas server, names a message in
 * the `errors` catalog that `values` can fill in. A plural message needs a numeric `count`.
 *
 * @param key - The candidate key.
 * @param values - The values the message would fill in. Defaults to none.
 */
export function isErrorKey(key: string, values: ErrorValues = {}): key is ErrorKey {
  const has = (name: string): boolean => Object.prototype.hasOwnProperty.call(enErrors, name);
  if (/_(?:one|other)$/.test(key)) return false;
  return has(key) || (has(`${key}_other`) && typeof values.count === 'number');
}

/**
 * Returns the English text of an error message with its values filled in.
 *
 * This reads the same catalog the editor translates from, so the English `message` of a
 * {@link PixelArtError} never drifts from what the editor shows.
 *
 * @param key - The error message's id.
 * @param values - The values for the message's `{{name}}` and `{{name, number}}` placeholders.
 * @returns The message with its placeholders replaced.
 */
export function englishMessage(key: ErrorKey, values: ErrorValues = {}): string {
  const messages: Readonly<Record<string, string>> = enErrors;
  const { count } = values;
  const template =
    (typeof count === 'number' ? messages[`${key}_${pluralRules.select(count)}`] : undefined) ??
    messages[key];
  return template.replace(
    /\{\{(\w+)(?:, (\w+))?\}\}/g,
    (_, name: string, format: string | undefined) => {
      const value = values[name];
      return format === 'number' && typeof value === 'number'
        ? numberFormat.format(value)
        : String(value);
    },
  );
}

/**
 * An error the editor can show in the reader's language.
 *
 * Its `message` is English, for logs, the canvas server and tests. The editor translates `key`
 * and `values` instead.
 */
export class PixelArtError extends Error {
  /** The id of the message in the `errors` catalog. */
  readonly key: ErrorKey;
  /** The values the message fills in. */
  readonly values: ErrorValues;

  /**
   * Creates an error from a catalog message.
   *
   * @param key - The error message's id.
   * @param values - The values for the message's placeholders.
   */
  constructor(key: ErrorKey, values: ErrorValues = {}) {
    super(englishMessage(key, values));
    this.name = 'PixelArtError';
    this.key = key;
    this.values = values;
  }
}
