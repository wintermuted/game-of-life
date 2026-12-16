import { MAX_DOCUMENT_JSON_LENGTH } from '../domain';

export function newDocumentId(): string {
  return globalThis.crypto.randomUUID();
}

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

export async function readTextFile(file: File): Promise<string> {
  if (file.size > MAX_DOCUMENT_JSON_LENGTH * 4)
    throw new Error('File is too large to be a pixel art document.');
  return file.text();
}

export function jsonFileName(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return `${base || 'pixel-art'}.pixel.json`;
}
