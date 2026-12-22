import type { ParseKeys, TFunction, TOptions } from 'i18next';
import { PixelArtError } from './PixelArtError';
import { errorText, type StorageFailure } from './errorText';

/** A value a {@link CatalogMessage} fills in: text, a number, or a message translated with it. */
export type MessageValue = string | number | Message;

/** A catalog message, translated each time it is shown. */
export interface CatalogMessage {
  /** The message's key in the catalog. */
  readonly key: ParseKeys;
  /**
   * The values for the message's placeholders. A nested message is translated too, and a number
   * named `count` also picks the plural form.
   */
  readonly values?: Readonly<Record<string, MessageValue>>;
}

/** Text with no catalog entry, such as an error from outside the editor, shown as it is. */
export interface PlainMessage {
  /** The text to show, usually in English. */
  readonly text: string;
}

/** A translatable error, translated with {@link errorText} each time it is shown. */
export interface ErrorMessage {
  /** The error, kept whole so every kind `errorText` can translate is translated. */
  readonly error: PixelArtError;
}

/**
 * Text for the reader, kept as data rather than as translated text, so a message already on screen
 * follows the reader's language when they switch it.
 */
export type Message = CatalogMessage | PlainMessage | ErrorMessage;

/** An error whose reason is a {@link Message}, so the editor can show it in the reader's language. */
export class MessageError extends Error {
  /** Why the operation failed. */
  readonly reason: Message;

  /**
   * Creates an error from a message. Its `message`, for logs, is the catalog key, plain text or
   * the English text of the error.
   *
   * @param reason - Why the operation failed.
   */
  constructor(reason: Message) {
    super('text' in reason ? reason.text : 'error' in reason ? reason.error.message : reason.key);
    this.name = 'MessageError';
    this.reason = reason;
  }
}

/**
 * Returns a message as text in the active language, translating any nested messages first.
 *
 * @param t - The translate function for the active language.
 * @param message - The message to show.
 * @returns The text to show the reader.
 */
export function messageText(t: TFunction, message: Message): string {
  if ('text' in message) return message.text;
  if ('error' in message) return errorText(t, message.error);
  const values = Object.fromEntries(
    Object.entries(message.values ?? {}).map(([name, value]) => [
      name,
      typeof value === 'object' ? messageText(t, value) : value,
    ]),
  );
  return t(message.key, values as TOptions);
}

/**
 * Returns a thrown value as a message.
 *
 * @param cause - The thrown value. A {@link PixelArtError} or {@link MessageError} is translated;
 * any other error shows its own message, which stays in English.
 * @returns The message that says why the operation failed.
 */
export function causeMessage(cause: unknown): Message {
  if (cause instanceof PixelArtError) return { error: cause };
  if (cause instanceof MessageError) return cause.reason;
  return { text: cause instanceof Error ? cause.message : String(cause) };
}

/**
 * Returns why a storage operation failed, as a message translated where it can be.
 *
 * @param failure - The failed result.
 * @returns The translatable reason, or its English text when it has no translation.
 */
export function failureMessage(failure: StorageFailure): Message {
  return failure.localized ? causeMessage(failure.localized) : { text: failure.error };
}
