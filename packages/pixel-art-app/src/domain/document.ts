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

/** The `format` value every pixel art document carries. */
export const PIXEL_DOCUMENT_FORMAT = 'game-of-life.pixel-art';
/** The document version that is written, with frames, play count and optional palette rows. */
export const PIXEL_DOCUMENT_VERSION = 2;
/** The old single-image (`pixels`) document version, still loaded as a one-frame animation. */
export const LEGACY_PIXEL_DOCUMENT_VERSION = 1;
/** The width and height of new artwork, in pixels. */
export const DEFAULT_DIMENSION = 32;
/** The longest document file accepted by {@link parsePixelDocument}, in characters. */
export const MAX_DOCUMENT_JSON_LENGTH = 2_000_000;
const MAX_PALETTE = 0xffff;

const ID_PATTERN = /^[a-z0-9][a-z0-9-]{7,63}$/;
const COLOR_PATTERN = /^#[0-9a-f]{6}$/;
// oxlint-disable-next-line no-control-regex
const CONTROL_PATTERN = /[\u0000-\u001f\u007f]/;
const BASE_KEYS = ['format', 'version', 'id', 'name', 'width', 'height'];
const LEGACY_KEYS = [...BASE_KEYS, 'pixels'];
const DOCUMENT_KEYS = [...BASE_KEYS, 'plays', 'palette', 'frames', 'sheet'];

/** An opaque color as a lowercase `#rrggbb` hex string. */
export type PixelColor = string;
/** One pixel: a {@link PixelColor}, or `null` when it is transparent. */
export type Pixel = PixelColor | null;

/** One flat image: row-major pixels from the top-left. */
export interface PixelImage {
  /** The width, in pixels. */
  width: number;
  /** The height, in pixels. */
  height: number;
  /** The pixels, row by row from the top-left, with `width * height` entries. */
  pixels: readonly Pixel[];
}

/** One frame of an animation. */
export interface PixelFrame {
  /** The pixels, row by row from the top-left, with one entry per pixel of the artwork. */
  pixels: readonly Pixel[];
  /** How long the frame shows, in milliseconds, from `0` to {@link MAX_FRAME_DELAY_MS}. */
  delayMs: number;
}

/** A validated pixel art document: an animation of one or more same-sized frames. */
export interface PixelDocument {
  /** The document format marker, always {@link PIXEL_DOCUMENT_FORMAT}. */
  format: typeof PIXEL_DOCUMENT_FORMAT;
  /** The document version, always {@link PIXEL_DOCUMENT_VERSION} once loaded. */
  version: typeof PIXEL_DOCUMENT_VERSION;
  /** The id: 8-64 lowercase letters, digits or hyphens, starting with a letter or digit. */
  id: string;
  /** The normalized display name, 1 to {@link MAX_NAME_LENGTH} characters. */
  name: string;
  /** The width of every frame, in pixels. */
  width: number;
  /** The height of every frame, in pixels. */
  height: number;
  /** How many times the animation plays; `0` loops forever. */
  plays: number;
  /** The frames, in playback order. There is always at least one. */
  frames: readonly PixelFrame[];
  /** The spritesheet layout of a sheet document, whose one frame holds every cell. */
  sheet?: SheetMetadata;
}

/** Settings for {@link createPixelDocument}. */
export interface NewDocumentOptions {
  /** The id of the new document. */
  id: string;
  /** The display name. It is normalized before use. */
  name: string;
  /** The width, in pixels. Defaults to {@link DEFAULT_DIMENSION}. */
  width?: number;
  /** The height, in pixels. Defaults to {@link DEFAULT_DIMENSION}. */
  height?: number;
}

/** The result of {@link validatePixelDocument}: the valid document, or every problem found. */
export type ValidationResult =
  | { ok: true; document: PixelDocument }
  | { ok: false; errors: string[] };

/** An error thrown when a value is not a valid pixel art document. */
export class PixelDocumentError extends Error {
  /** The validation problems, as human-readable messages. */
  readonly errors: string[];

  /** Creates an error whose message lists every problem in `errors`. */
  constructor(errors: string[]) {
    super(`Invalid pixel document: ${errors.join('; ')}`);
    this.name = 'PixelDocumentError';
    this.errors = errors;
  }
}

/** Returns whether a value is a valid document id: 8-64 lowercase letters, digits or hyphens. */
export function isValidDocumentId(value: unknown): value is string {
  return typeof value === 'string' && ID_PATTERN.test(value);
}

/** Returns whether a value is a lowercase `#rrggbb` color. */
export function isPixelColor(value: unknown): value is PixelColor {
  return typeof value === 'string' && COLOR_PATTERN.test(value);
}

/** Returns whether a value is a plain object (not `null` or an array). */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Returns the problems with a document name, or an empty array if it is valid. */
function nameErrors(name: unknown): string[] {
  if (typeof name !== 'string') return ['name must be a string'];
  if (CONTROL_PATTERN.test(name)) return ['name must not contain control characters'];
  if (name !== normalizeName(name)) return ['name must not have extra whitespace'];
  if (name.length === 0 || name.length > MAX_NAME_LENGTH)
    return [`name must be 1-${MAX_NAME_LENGTH} characters`];
  return [];
}

/**
 * Returns the problems with a pixel array, stopping at the first bad pixel. A `null` size
 * skips the length check; `label` names the field in messages.
 */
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

/**
 * Returns the hex digits per pixel in a stored row: 2 for up to 255 colors, otherwise 4.
 * A digit value of `0` is transparent and `n` is `palette[n - 1]`.
 */
export function paletteDigits(paletteSize: number): 2 | 4 {
  return paletteSize <= 0xff ? 2 : 4;
}

/** Decodes a stored frame's palette `rows` into pixels, or returns the first problem found. */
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

/** Returns the problems with an optional document palette, or an empty array if it is valid. */
function paletteErrors(palette: unknown): string[] {
  if (palette === undefined) return [];
  if (!Array.isArray(palette) || palette.length > MAX_PALETTE)
    return [`palette must be an array of at most ${MAX_PALETTE} colors`];
  if (!palette.every(isPixelColor)) return ['palette entries must be lowercase #rrggbb colors'];
  if (new Set(palette).size !== palette.length) return ['palette must not repeat colors'];
  return [];
}

/** Decodes version 2 `frames` in `pixels` or `rows` form, or returns the first problem found. */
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

/** Returns the problems with a raw document's fields, format, id, name and dimensions. */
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

/** Builds a current-version document from a validated raw document and its decoded parts. */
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

/**
 * Checks whether a value is a valid pixel art document and converts it to the current version.
 *
 * Accepts version 1 objects, version 2 objects with colored `pixels` frames (the editor
 * and agent form) and version 2 objects with palette `rows` (the stored form). The
 * returned document always uses `pixels` frames, which are frozen.
 */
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

/**
 * Returns a value as a valid current-version document, like {@link validatePixelDocument}.
 *
 * @throws `PixelDocumentError` if the value is not a valid document.
 */
export function assertPixelDocument(input: unknown): PixelDocument {
  const result = validatePixelDocument(input);
  if (!result.ok) throw new PixelDocumentError(result.errors);
  return result.document;
}

/**
 * Creates a blank, transparent single-frame document that plays forever.
 *
 * @throws `PixelDocumentError` if the id, name or dimensions are invalid.
 */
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

/**
 * Converts a document to the stored form: a palette in first-use order and one hex string
 * per row, so files stay small, deterministic and line-diffable.
 *
 * @throws `PixelDocumentError` if the document is invalid or uses more than 65,535 colors.
 */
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

/**
 * Returns a document as pretty-printed stored-form JSON, ending with a newline.
 *
 * @throws `PixelDocumentError` if the document is invalid.
 */
export function serializePixelDocument(document: PixelDocument): string {
  return `${JSON.stringify(toStoredDocument(document), null, 2)}\n`;
}

/**
 * Parses the text of a document file in any accepted form.
 *
 * @throws `PixelDocumentError` if the text is too long, is not JSON or is not a document.
 */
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

/**
 * Returns a document frame, by 0-based index, as a flat image that shares its pixels.
 *
 * @throws `RangeError` if the frame does not exist.
 */
export function frameImage(document: PixelDocument, frameIndex = 0): PixelImage {
  const frame = document.frames[frameIndex];
  if (!frame) throw new RangeError(`Frame ${frameIndex} does not exist.`);
  return { width: document.width, height: document.height, pixels: frame.pixels };
}

/** Returns the index in a row-major pixel array of the pixel at 0-based `x` and `y`. */
export function pixelIndex(image: Pick<PixelImage, 'width'>, x: number, y: number): number {
  return y * image.width + x;
}

/** Returns whether `x` and `y` are whole numbers that name a pixel inside an image. */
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

/** Returns the pixel at 0-based `x` and `y`, or `null` (transparent) if it is out of bounds. */
export function getPixel(image: PixelImage, x: number, y: number): Pixel {
  return isInBounds(image, x, y) ? image.pixels[pixelIndex(image, x, y)] : null;
}

/**
 * Returns a copy of a document with a new id and a normalized name (defaults to its own).
 *
 * @throws `PixelDocumentError` if the id or name is invalid.
 */
export function withIdentity(
  document: PixelDocument,
  id: string,
  name = document.name,
): PixelDocument {
  return assertPixelDocument({ ...document, id, name: normalizeName(name) });
}

/** Returns whether two documents have the same stored form. */
export function documentsEqual(a: PixelDocument, b: PixelDocument): boolean {
  return serializePixelDocument(a) === serializePixelDocument(b);
}
