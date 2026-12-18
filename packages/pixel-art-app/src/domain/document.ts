// Pure Pixel Art document model: no React, DOM, or storage dependencies so the
// browser editor and the canvas server share one strict contract.

import {
  DEFAULT_FRAME_DELAY_MS,
  MAX_DIMENSION,
  MAX_DOCUMENT_PIXELS,
  MAX_FRAME_DELAY_MS,
  MAX_FRAMES,
  MAX_NAME_LENGTH,
  MAX_PLAYS,
  MIN_DIMENSION,
  isFrameDelay,
  isValidDimension,
  normalizeName,
} from './documentLimits';
import { MAX_EDITABLE_SHEET_SIDE, SheetMetadata, readSheetMetadata } from './spritesheet';

export {
  DEFAULT_FRAME_DELAY_MS,
  MAX_DIMENSION,
  MAX_DOCUMENT_PIXELS,
  MAX_FRAME_DELAY_MS,
  MAX_FRAMES,
  MAX_NAME_LENGTH,
  MAX_PLAYS,
  MIN_DIMENSION,
  isFrameDelay,
  isValidDimension,
  normalizeName,
} from './documentLimits';

export const PIXEL_DOCUMENT_FORMAT = 'game-of-life.pixel-art';
export const PIXEL_DOCUMENT_VERSION = 2;
// Version 1 stored a single image as `pixels`; it still loads as a one-frame animation.
export const LEGACY_PIXEL_DOCUMENT_VERSION = 1;
export const DEFAULT_DIMENSION = 32;
export const MAX_DOCUMENT_JSON_LENGTH = 2_000_000;
const MAX_PALETTE = 0xffff;

const ID_PATTERN = /^[a-z0-9][a-z0-9-]{7,63}$/;
const COLOR_PATTERN = /^#[0-9a-f]{6}$/;
// oxlint-disable-next-line no-control-regex
const CONTROL_PATTERN = /[\u0000-\u001f\u007f]/;
const BASE_KEYS = ['format', 'version', 'id', 'name', 'width', 'height'];
const LEGACY_KEYS = [...BASE_KEYS, 'pixels'];
const DOCUMENT_KEYS = [...BASE_KEYS, 'plays', 'palette', 'frames', 'sheet'];

export type PixelColor = string;
export type Pixel = PixelColor | null;

// One flat image: row-major pixels from the top-left.
export interface PixelImage {
  width: number;
  height: number;
  pixels: readonly Pixel[];
}

export interface PixelFrame {
  pixels: readonly Pixel[];
  delayMs: number;
}

export interface PixelDocument {
  format: typeof PIXEL_DOCUMENT_FORMAT;
  version: typeof PIXEL_DOCUMENT_VERSION;
  id: string;
  name: string;
  width: number;
  height: number;
  // How many times the animation plays; 0 loops forever.
  plays: number;
  frames: readonly PixelFrame[];
  // Sheet documents keep the original bitmap in a single frame; clips reference its cells.
  sheet?: SheetMetadata;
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

export function isValidDocumentId(value: unknown): value is string {
  return typeof value === 'string' && ID_PATTERN.test(value);
}

export function isPixelColor(value: unknown): value is PixelColor {
  return typeof value === 'string' && COLOR_PATTERN.test(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function nameErrors(name: unknown): string[] {
  if (typeof name !== 'string') return ['name must be a string'];
  if (CONTROL_PATTERN.test(name)) return ['name must not contain control characters'];
  if (name !== normalizeName(name)) return ['name must not have extra whitespace'];
  if (name.length === 0 || name.length > MAX_NAME_LENGTH)
    return [`name must be 1-${MAX_NAME_LENGTH} characters`];
  return [];
}

function pixelErrors(pixels: unknown, size: number | null, label: string): string[] {
  if (!Array.isArray(pixels)) return [`${label} must be an array`];
  const errors: string[] = [];
  if (size !== null && pixels.length !== size)
    errors.push(`${label} must contain width x height (${size}) entries`);
  for (let index = 0; index < pixels.length; index++) {
    // Sparse holes are rejected along with non-color values.
    if (!(index in pixels) || (pixels[index] !== null && !isPixelColor(pixels[index]))) {
      errors.push(
        `${label.replace('pixels', 'pixel')} ${index} must be null or a lowercase #rrggbb color`,
      );
      break;
    }
  }
  return errors;
}

// Each stored row is a hex string with paletteDigits per pixel: 0 is transparent and
// n is palette[n - 1]. Two digits cover 255 colors; larger palettes use four.
export function paletteDigits(paletteSize: number): 2 | 4 {
  return paletteSize <= 0xff ? 2 : 4;
}

function decodeRows(
  rows: unknown,
  palette: readonly PixelColor[],
  width: number,
  height: number,
  label: string,
): { pixels: Pixel[] } | { error: string } {
  if (!Array.isArray(rows) || rows.length !== height)
    return { error: `${label}.rows must contain ${height} rows` };
  const digits = paletteDigits(palette.length);
  const pattern = new RegExp(`^[0-9a-f]{${width * digits}}$`);
  const pixels: Pixel[] = [];
  for (let y = 0; y < height; y++) {
    const row = rows[y];
    if (typeof row !== 'string' || !pattern.test(row))
      return { error: `${label}.rows[${y}] must be ${width * digits} lowercase hex digits` };
    for (let x = 0; x < width; x++) {
      const value = parseInt(row.slice(x * digits, (x + 1) * digits), 16);
      if (value > palette.length)
        return { error: `${label}.rows[${y}] references a color outside the palette` };
      pixels.push(value === 0 ? null : palette[value - 1]);
    }
  }
  return { pixels };
}

function paletteErrors(palette: unknown): string[] {
  if (palette === undefined) return [];
  if (!Array.isArray(palette) || palette.length > MAX_PALETTE)
    return [`palette must be an array of at most ${MAX_PALETTE} colors`];
  if (!palette.every(isPixelColor)) return ['palette entries must be lowercase #rrggbb colors'];
  if (new Set(palette).size !== palette.length) return ['palette must not repeat colors'];
  return [];
}

function frameErrors(
  record: Record<string, unknown>,
  width: number,
  height: number,
): { frames: PixelFrame[] } | { errors: string[] } {
  const { frames, palette } = record;
  if (!Array.isArray(frames) || frames.length === 0 || frames.length > MAX_FRAMES)
    return { errors: [`frames must contain 1-${MAX_FRAMES} frames`] };
  if (frames.length * width * height > MAX_DOCUMENT_PIXELS)
    return { errors: [`frames must contain at most ${MAX_DOCUMENT_PIXELS} pixels in total`] };
  const decoded: PixelFrame[] = [];
  for (let index = 0; index < frames.length; index++) {
    const frame: unknown = frames[index];
    const label = `frames[${index}]`;
    if (!isRecord(frame)) return { errors: [`${label} must be an object`] };
    const extra = Object.keys(frame).filter((key) => !['delayMs', 'pixels', 'rows'].includes(key));
    if (extra.length > 0) return { errors: [`${label} has unknown field "${extra[0]}"`] };
    if (!isFrameDelay(frame.delayMs))
      return { errors: [`${label}.delayMs must be an integer 0-${MAX_FRAME_DELAY_MS}`] };
    if ((frame.pixels === undefined) === (frame.rows === undefined))
      return { errors: [`${label} must have exactly one of pixels or rows`] };
    if (frame.rows !== undefined) {
      if (!Array.isArray(palette)) return { errors: [`${label}.rows requires a palette`] };
      const result = decodeRows(frame.rows, palette as PixelColor[], width, height, label);
      if ('error' in result) return { errors: [result.error] };
      decoded.push({ pixels: Object.freeze(result.pixels), delayMs: frame.delayMs });
    } else {
      const errors = pixelErrors(frame.pixels, width * height, `${label}.pixels`);
      if (errors.length > 0) return { errors };
      decoded.push({
        pixels: Object.freeze([...(frame.pixels as Pixel[])]),
        delayMs: frame.delayMs,
      });
    }
  }
  return { frames: decoded };
}

function identityErrors(
  record: Record<string, unknown>,
  keys: string[],
  maxDimension: number,
): string[] {
  const errors: string[] = [];
  for (const key of Object.keys(record))
    if (!keys.includes(key)) errors.push(`unknown field "${key}"`);
  if (record.format !== PIXEL_DOCUMENT_FORMAT)
    errors.push(`format must be "${PIXEL_DOCUMENT_FORMAT}"`);
  if (!isValidDocumentId(record.id))
    errors.push('id must be 8-64 lowercase letters, digits, or hyphens');
  errors.push(...nameErrors(record.name));
  if (!isValidDimension(record.width, maxDimension))
    errors.push(`width must be an integer ${MIN_DIMENSION}-${maxDimension}`);
  if (!isValidDimension(record.height, maxDimension))
    errors.push(`height must be an integer ${MIN_DIMENSION}-${maxDimension}`);
  return errors;
}

function build(
  record: Record<string, unknown>,
  frames: PixelFrame[],
  plays: number,
  sheet?: SheetMetadata,
): PixelDocument {
  return {
    format: PIXEL_DOCUMENT_FORMAT,
    version: PIXEL_DOCUMENT_VERSION,
    id: record.id as string,
    name: record.name as string,
    width: record.width as number,
    height: record.height as number,
    plays,
    frames: Object.freeze(frames),
    ...(sheet ? { sheet } : {}),
  };
}

// Accepts version 1 objects, version 2 objects with colored `pixels` frames (the editor
// and agent form) and version 2 objects with palette `rows` (the stored form).
export function validatePixelDocument(input: unknown): ValidationResult {
  if (!isRecord(input)) return { ok: false, errors: ['document must be an object'] };
  const legacy = input.version === LEGACY_PIXEL_DOCUMENT_VERSION;
  if (!legacy && input.version !== PIXEL_DOCUMENT_VERSION)
    return {
      ok: false,
      errors: [`version must be ${LEGACY_PIXEL_DOCUMENT_VERSION} or ${PIXEL_DOCUMENT_VERSION}`],
    };
  const { width, height, sheet } = input;
  const maxDimension = !legacy && sheet !== undefined ? MAX_EDITABLE_SHEET_SIDE : MAX_DIMENSION;
  const errors = identityErrors(input, legacy ? LEGACY_KEYS : DOCUMENT_KEYS, maxDimension);
  const sized = isValidDimension(width, maxDimension) && isValidDimension(height, maxDimension);
  if (legacy) {
    errors.push(...pixelErrors(input.pixels, sized ? width * height : null, 'pixels'));
    if (errors.length > 0) return { ok: false, errors };
    const pixels = Object.freeze([...(input.pixels as Pixel[])]);
    return { ok: true, document: build(input, [{ pixels, delayMs: DEFAULT_FRAME_DELAY_MS }], 0) };
  }
  const plays = input.plays ?? 0;
  if (typeof plays !== 'number' || !Number.isInteger(plays) || plays < 0 || plays > MAX_PLAYS)
    errors.push(`plays must be an integer 0-${MAX_PLAYS}`);
  errors.push(...paletteErrors(input.palette));
  if (errors.length > 0 || !sized) return { ok: false, errors };
  let metadata: SheetMetadata | undefined;
  if (sheet !== undefined) {
    if (!Array.isArray(input.frames) || input.frames.length !== 1)
      return { ok: false, errors: ['A spritesheet must contain exactly one bitmap.'] };
    try {
      metadata = readSheetMetadata(sheet, width, height);
    } catch (error) {
      return { ok: false, errors: [error instanceof Error ? error.message : String(error)] };
    }
  }
  const result = frameErrors(input, width, height);
  if ('errors' in result) return { ok: false, errors: result.errors };
  return { ok: true, document: build(input, result.frames, plays as number, metadata) };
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
    plays: 0,
    frames: [{ pixels: new Array<Pixel>(size).fill(null), delayMs: DEFAULT_FRAME_DELAY_MS }],
  });
}

// The stored form: a palette in first-use order and one hex string per row, so files stay
// small, deterministic and line-diffable.
export function toStoredDocument(document: PixelDocument): Record<string, unknown> {
  const valid = assertPixelDocument(document);
  const palette = new Map<PixelColor, number>();
  for (const frame of valid.frames)
    for (const pixel of frame.pixels)
      if (pixel && !palette.has(pixel)) palette.set(pixel, palette.size + 1);
  if (palette.size > MAX_PALETTE)
    throw new PixelDocumentError([`the editable format supports at most ${MAX_PALETTE} colors`]);
  const digits = paletteDigits(palette.size);
  const frames = valid.frames.map((frame) => {
    const rows: string[] = [];
    for (let y = 0; y < valid.height; y++) {
      let row = '';
      for (let x = 0; x < valid.width; x++) {
        const pixel = frame.pixels[y * valid.width + x];
        row += (pixel ? (palette.get(pixel) as number) : 0).toString(16).padStart(digits, '0');
      }
      rows.push(row);
    }
    return { delayMs: frame.delayMs, rows };
  });
  return {
    format: valid.format,
    version: valid.version,
    id: valid.id,
    name: valid.name,
    width: valid.width,
    height: valid.height,
    plays: valid.plays,
    palette: [...palette.keys()],
    frames,
    ...(valid.sheet ? { sheet: valid.sheet } : {}),
  };
}

export function serializePixelDocument(document: PixelDocument): string {
  return `${JSON.stringify(toStoredDocument(document), null, 2)}\n`;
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

export function frameImage(document: PixelDocument, frameIndex = 0): PixelImage {
  const frame = document.frames[frameIndex];
  if (!frame) throw new RangeError(`Frame ${frameIndex} does not exist.`);
  return { width: document.width, height: document.height, pixels: frame.pixels };
}

export function pixelIndex(image: Pick<PixelImage, 'width'>, x: number, y: number): number {
  return y * image.width + x;
}

export function isInBounds(
  image: Pick<PixelImage, 'width' | 'height'>,
  x: number,
  y: number,
): boolean {
  return (
    Number.isInteger(x) &&
    Number.isInteger(y) &&
    x >= 0 &&
    y >= 0 &&
    x < image.width &&
    y < image.height
  );
}

export function getPixel(image: PixelImage, x: number, y: number): Pixel {
  return isInBounds(image, x, y) ? image.pixels[pixelIndex(image, x, y)] : null;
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
