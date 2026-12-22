// The JSON form of a translatable error, which the canvas server sends and the editor reads back.

import { ErrorKey, ErrorValues, PixelArtError, isErrorKey } from '../i18n/PixelArtError';
import { PixelDocumentError } from './documentChecks';

/** A translatable error as plain JSON data: a catalog key and the values it fills in. */
export interface ErrorData {
  /** The id of the message in the `errors` catalog. */
  key: string;
  /** The values the message fills in. */
  values: ErrorValues;
  /** The problems of an `invalidDocument` error, each in the same form. */
  problems?: ErrorData[];
}

/** Returns an error as JSON data, including every problem of a {@link PixelDocumentError}. */
export function toErrorData(error: PixelArtError): ErrorData {
  return {
    key: error.key,
    values: { ...error.values },
    ...(error instanceof PixelDocumentError ? { problems: error.problems.map(toErrorData) } : {}),
  };
}

/** Returns whether a value is a record of string and number values. */
function isErrorValues(value: unknown): value is ErrorValues {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    Object.values(value).every((item) => typeof item === 'string' || typeof item === 'number')
  );
}

/** Returns untrusted data as a known message and its values, or `null` if it is not one. */
function readMessage(
  data: unknown,
): { key: ErrorKey; values: ErrorValues; problems: unknown } | null {
  if (typeof data !== 'object' || data === null) return null;
  const { key, values = {}, problems } = data as Record<string, unknown>;
  return typeof key === 'string' && isErrorValues(values) && isErrorKey(key, values)
    ? { key, values, problems }
    : null;
}

/**
 * Reads JSON data, such as an error from the canvas server, as a translatable error.
 *
 * @param data - The untrusted data.
 * @returns The error, or `null` if the data does not name a known message with valid values, or
 * an `invalidDocument` error does not list valid problems.
 */
export function fromErrorData(data: unknown): PixelArtError | null {
  const message = readMessage(data);
  if (!message) return null;
  if (message.key !== 'invalidDocument') return new PixelArtError(message.key, message.values);
  if (!Array.isArray(message.problems) || message.problems.length === 0) return null;
  const problems: PixelArtError[] = [];
  for (const item of message.problems) {
    const problem = readMessage(item);
    if (!problem || problem.key === 'invalidDocument') return null;
    problems.push(new PixelArtError(problem.key, problem.values));
  }
  return new PixelDocumentError(problems);
}
