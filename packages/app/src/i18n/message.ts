import type { ParseKeys, TFunction, TOptions } from 'i18next';
import { translateOrDefault } from '@game-of-life/i18n';

/**
 * The label of a data-driven item, such as a ruleset's name, whose catalog key is built at run
 * time and may be missing.
 */
export interface DataLabel {
  /** The label's full catalog key, such as `rulesetNames.conway`. */
  readonly labelKey: string;
  /** The text shown when the active catalogs have no entry for the key. */
  readonly fallback: string;
}

/** A value a {@link Message} fills in: text, a number, a nested message or a data label. */
export type MessageValue = string | number | Message | DataLabel;

/**
 * Text for the reader, kept as a catalog key and values rather than as translated text, so a
 * message already on screen follows the reader's language when they switch it.
 */
export interface Message {
  /** The message's key in the catalog. */
  readonly key: ParseKeys;
  /**
   * The values for the message's placeholders. Nested messages and data labels are translated
   * too, and a number named `count` also picks the plural form.
   */
  readonly values?: Readonly<Record<string, MessageValue>>;
}

/**
 * Returns a message value as it is filled in, translating it if it is a message or data label.
 *
 * @param t - The translate function for the active language.
 * @param value - The value to fill in.
 * @returns The text or number to fill in.
 */
function valueText(t: TFunction, value: MessageValue): string | number {
  if (typeof value !== 'object') return value;
  if ('labelKey' in value) return translateOrDefault(t, value.labelKey, value.fallback);
  return messageText(t, value);
}

/**
 * Returns a message's values as they are filled in, with nested messages and data labels
 * translated.
 *
 * @param t - The translate function for the active language.
 * @param message - The message whose values to fill in.
 */
export function messageValues(t: TFunction, message: Message): Record<string, string | number> {
  return Object.fromEntries(
    Object.entries(message.values ?? {}).map(([name, value]) => [name, valueText(t, value)]),
  );
}

/**
 * Returns a message as text in the active language. Use `MessageText` instead to show a message
 * whose catalog text tags a name with `<value>`.
 *
 * @param t - The translate function for the active language.
 * @param message - The message to show.
 * @returns The text to show the reader.
 */
export function messageText(t: TFunction, message: Message): string {
  return t(message.key, messageValues(t, message) as TOptions);
}
