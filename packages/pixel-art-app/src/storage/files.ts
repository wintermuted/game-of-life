import { MAX_DOCUMENT_JSON_LENGTH } from '../domain';
import { PixelArtError } from '../i18n/PixelArtError';

/** Returns a new random document id (a lowercase UUID). */
export function newDocumentId(): string {
  return globalThis.crypto.randomUUID();
}

/** Starts a browser download of a blob under a file name. */
export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = window.document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.rel = 'noopener';
  window.document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

/**
 * Reads a chosen file as text.
 *
 * @throws `PixelArtError` if the file is too large to be a pixel art document.
 */
export async function readTextFile(file: File): Promise<string> {
  if (file.size > MAX_DOCUMENT_JSON_LENGTH * 4) throw new PixelArtError('fileTooLarge');
  return file.text();
}

/** Returns a download file name for a document, such as `my-cat.pixel.json`. */
export function jsonFileName(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return `${base || 'pixel-art'}.pixel.json`;
}
