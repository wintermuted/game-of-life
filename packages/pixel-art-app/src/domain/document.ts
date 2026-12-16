// Pure Pixel Art document model: no React, DOM, or storage dependencies so the
// browser editor and the canvas server share one strict contract.

export const PIXEL_DOCUMENT_FORMAT = 'game-of-life.pixel-art';
export const PIXEL_DOCUMENT_VERSION = 1;
export const MIN_DIMENSION = 1;
export const MAX_DIMENSION = 128;
export const DEFAULT_DIMENSION = 32;
export const MAX_NAME_LENGTH = 80;
export const MAX_DOCUMENT_JSON_LENGTH = 1_000_000;

const ID_PATTERN = /^[a-z0-9][a-z0-9-]{7,63}$/;
const COLOR_PATTERN = /^#[0-9a-f]{6}$/;
// oxlint-disable-next-line no-control-regex
const CONTROL_PATTERN = /[\u0000-\u001f\u007f]/;
const DOCUMENT_KEYS = ['format', 'version', 'id', 'name', 'width', 'height', 'pixels'];

export type PixelColor = string;
export type Pixel = PixelColor | null;

export interface PixelDocument {
  format: typeof PIXEL_DOCUMENT_FORMAT;
  version: typeof PIXEL_DOCUMENT_VERSION;
  id: string;
  name: string;
  width: number;
  height: number;
  pixels: readonly Pixel[];
}

export interface NewDocumentOptions {
  id: string;
  name: string;
  width?: number;
  height?: number;
}

export type ValidationResult =
  | { ok: true; document: PixelDocument }
  | { ok: false; errors: string[] };

export class PixelDocumentError extends Error {
  readonly errors: string[];

  constructor(errors: string[]) {
    super(`Invalid pixel document: ${errors.join('; ')}`);
    this.name = 'PixelDocumentError';
    this.errors = errors;
  }
}

export function isValidDimension(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= MIN_DIMENSION &&
    value <= MAX_DIMENSION
  );
}

export function isValidDocumentId(value: unknown): value is string {
  return typeof value === 'string' && ID_PATTERN.test(value);
}

export function isPixelColor(value: unknown): value is PixelColor {
  return typeof value === 'string' && COLOR_PATTERN.test(value);
}

export function normalizeName(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

function nameErrors(name: unknown): string[] {
  if (typeof name !== 'string') return ['name must be a string'];
  if (CONTROL_PATTERN.test(name)) return ['name must not contain control characters'];
  if (name !== normalizeName(name)) return ['name must not have extra whitespace'];
  if (name.length === 0 || name.length > MAX_NAME_LENGTH)
    return [`name must be 1-${MAX_NAME_LENGTH} characters`];
  return [];
}

function pixelErrors(pixels: unknown, width: unknown, height: unknown): string[] {
  if (!Array.isArray(pixels)) return ['pixels must be an array'];
  const errors: string[] = [];
  if (isValidDimension(width) && isValidDimension(height) && pixels.length !== width * height)
    errors.push(`pixels must contain width x height (${width * height}) entries`);
  for (let index = 0; index < pixels.length; index++) {
    // Sparse holes are rejected along with non-color values.
    if (!(index in pixels) || (pixels[index] !== null && !isPixelColor(pixels[index]))) {
      errors.push(`pixel ${index} must be null or a lowercase #rrggbb color`);
      break;
    }
  }
  return errors;
}

export function validatePixelDocument(input: unknown): ValidationResult {
  if (typeof input !== 'object' || input === null || Array.isArray(input))
    return { ok: false, errors: ['document must be an object'] };
  const record = input as Record<string, unknown>;
  const errors: string[] = [];
  for (const key of Object.keys(record))
    if (!DOCUMENT_KEYS.includes(key)) errors.push(`unknown field "${key}"`);
  if (record.format !== PIXEL_DOCUMENT_FORMAT)
    errors.push(`format must be "${PIXEL_DOCUMENT_FORMAT}"`);
  if (record.version !== PIXEL_DOCUMENT_VERSION)
    errors.push(`version must be ${PIXEL_DOCUMENT_VERSION}`);
  if (!isValidDocumentId(record.id))
    errors.push('id must be 8-64 lowercase letters, digits, or hyphens');
  errors.push(...nameErrors(record.name));
  const { width, height, pixels } = record;
  if (!isValidDimension(width))
    errors.push(`width must be an integer ${MIN_DIMENSION}-${MAX_DIMENSION}`);
  if (!isValidDimension(height))
    errors.push(`height must be an integer ${MIN_DIMENSION}-${MAX_DIMENSION}`);
  errors.push(...pixelErrors(pixels, width, height));
  if (errors.length > 0) return { ok: false, errors };
  return {
    ok: true,
    document: {
      format: PIXEL_DOCUMENT_FORMAT,
      version: PIXEL_DOCUMENT_VERSION,
      id: record.id as string,
      name: record.name as string,
      width: width as number,
      height: height as number,
      pixels: Object.freeze([...(pixels as Pixel[])]),
    },
  };
}

export function assertPixelDocument(input: unknown): PixelDocument {
  const result = validatePixelDocument(input);
  if (!result.ok) throw new PixelDocumentError(result.errors);
  return result.document;
}

export function createPixelDocument({
  id,
  name,
  width = DEFAULT_DIMENSION,
  height = DEFAULT_DIMENSION,
}: NewDocumentOptions): PixelDocument {
  const size = isValidDimension(width) && isValidDimension(height) ? width * height : 0;
  return assertPixelDocument({
    format: PIXEL_DOCUMENT_FORMAT,
    version: PIXEL_DOCUMENT_VERSION,
    id,
    name: normalizeName(name),
    width,
    height,
    pixels: new Array<Pixel>(size).fill(null),
  });
}

export function serializePixelDocument(document: PixelDocument): string {
  const valid = assertPixelDocument(document);
  return `${JSON.stringify(
    {
      format: valid.format,
      version: valid.version,
      id: valid.id,
      name: valid.name,
      width: valid.width,
      height: valid.height,
      pixels: valid.pixels,
    },
    null,
    2,
  )}\n`;
}

export function parsePixelDocument(text: string): PixelDocument {
  if (text.length > MAX_DOCUMENT_JSON_LENGTH)
    throw new PixelDocumentError([`file must be at most ${MAX_DOCUMENT_JSON_LENGTH} characters`]);
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new PixelDocumentError(['file is not valid JSON']);
  }
  return assertPixelDocument(parsed);
}

export function pixelIndex(document: Pick<PixelDocument, 'width'>, x: number, y: number): number {
  return y * document.width + x;
}

export function isInBounds(
  document: Pick<PixelDocument, 'width' | 'height'>,
  x: number,
  y: number,
): boolean {
  return (
    Number.isInteger(x) &&
    Number.isInteger(y) &&
    x >= 0 &&
    y >= 0 &&
    x < document.width &&
    y < document.height
  );
}

export function getPixel(document: PixelDocument, x: number, y: number): Pixel {
  return isInBounds(document, x, y) ? document.pixels[pixelIndex(document, x, y)] : null;
}

export function withIdentity(
  document: PixelDocument,
  id: string,
  name = document.name,
): PixelDocument {
  return assertPixelDocument({ ...document, id, name: normalizeName(name) });
}

export function documentsEqual(a: PixelDocument, b: PixelDocument): boolean {
  return serializePixelDocument(a) === serializePixelDocument(b);
}
