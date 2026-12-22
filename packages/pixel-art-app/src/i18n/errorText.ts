import type { TFunction, TOptions } from 'i18next';
import { PixelDocumentError } from '../domain/documentChecks';
import { PixelArtError } from './PixelArtError';

/**
 * Returns a thrown value as text in the reader's language.
 *
 * @param t - The translate function for the active language.
 * @param cause - The thrown value. A {@link PixelArtError} is translated, and a
 * {@link PixelDocumentError} lists each of its problems translated; any other error shows its
 * own message, which stays in English.
 * @returns The text to show the reader.
 */
export function errorText(t: TFunction, cause: unknown): string {
  if (cause instanceof PixelDocumentError)
    return t('errors.invalidDocument', {
      problems: cause.problems.map((problem) => errorText(t, problem)),
    } as TOptions);
  if (cause instanceof PixelArtError)
    return t(`errors.${cause.key}`, { ...cause.values } as TOptions);
  return cause instanceof Error ? cause.message : String(cause);
}

/** A failed storage operation, as {@link failureText} reads it. */
export interface StorageFailure {
  /** The English reason. */
  error: string;
  /** The same reason as a translatable message, when the operation has one. */
  localized?: PixelArtError;
}

/**
 * Returns why a storage operation failed, in the reader's language where it can be.
 *
 * @param t - The translate function for the active language.
 * @param failure - The failed result.
 * @returns The translated reason, or its English text when it has no translation.
 */
export function failureText(t: TFunction, failure: StorageFailure): string {
  return failure.localized ? errorText(t, failure.localized) : failure.error;
}
