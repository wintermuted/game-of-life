// The field checks behind the document validator. Each problem is a PixelArtError whose
// field names and limits are values, so the editor can translate it.

import { PixelArtError } from '../i18n/PixelArtError';
import type { Pixel, PixelColor, PixelFrame } from './document';
import {
  MAX_DOCUMENT_PIXELS,
  MAX_FRAME_DELAY_MS,
  MAX_FRAMES,
  MAX_NAME_LENGTH,
  isFrameDelay,
  normalizeName,
} from './documentLimits';

/** The most colors the stored palette of a document can hold. */
export const MAX_PALETTE = 0xffff;
/** The fewest characters in a document id. */
export const MIN_ID_LENGTH = 8;
/** The most characters in a document id. */
export const MAX_ID_LENGTH = 64;

const ID_PATTERN = /^[a-z0-9][a-z0-9-]{7,63}$/;
const COLOR_PATTERN = /^#[0-9a-f]{6}$/;
// oxlint-disable-next-line no-control-regex
const CONTROL_PATTERN = /[\u0000-\u001f\u007f]/;
const FRAME_KEYS = ['delayMs', 'pixels', 'rows'];

/**
 * An error thrown when a value is not a valid pixel art document.
 *
 * The editor shows it as the `invalidDocument` message with every problem translated.
 */
export class PixelDocumentError extends PixelArtError {
  /** The problems found, each a message the editor can translate. */
  readonly problems: readonly PixelArtError[];
  /** The problems as English text, for logs and agents. */
  readonly errors: readonly string[];

  /**
   * Creates an error whose English message lists every problem.
   *
   * @param problems - The problems found, at least one.
   */
  constructor(problems: readonly PixelArtError[]) {
    super('invalidDocument');
    this.name = 'PixelDocumentError';
    this.problems = problems;
    this.errors = problems.map((problem) => problem.message);
    this.message = `Invalid pixel document: ${this.errors.join('; ')}`;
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
export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Returns the problems with a document name, or an empty array if it is valid. */
export function nameProblems(name: unknown): PixelArtError[] {
  const field = 'name';
  if (typeof name !== 'string') return [new PixelArtError('docNameType', { field })];
  if (CONTROL_PATTERN.test(name)) return [new PixelArtError('docNameControl', { field })];
  if (name !== normalizeName(name)) return [new PixelArtError('docNameSpacing', { field })];
  if (name.length === 0 || name.length > MAX_NAME_LENGTH)
    return [new PixelArtError('docNameLength', { field, min: 1, max: MAX_NAME_LENGTH })];
  return [];
}

/**
 * Returns the problems with a pixel array, stopping at the first bad pixel.
 *
 * @param pixels - The raw pixel array.
 * @param size - The number of entries it must have, or `null` to skip the length check.
 * @param field - The array's path in the document, such as `frames[0].pixels`.
 * @returns The problems, or an empty array if the pixels are valid.
 */
export function pixelProblems(
  pixels: unknown,
  size: number | null,
  field: string,
): PixelArtError[] {
  if (!Array.isArray(pixels)) return [new PixelArtError('docPixelsArray', { field })];
  const problems: PixelArtError[] = [];
  if (size !== null && pixels.length !== size)
    problems.push(new PixelArtError('docPixelsLength', { field, count: size }));
  for (let index = 0; index < pixels.length; index++) {
    // Sparse holes are rejected along with non-color values.
    if (!(index in pixels) || (pixels[index] !== null && !isPixelColor(pixels[index]))) {
      problems.push(new PixelArtError('docPixelColor', { field: `${field}[${index}]` }));
      break;
    }
  }
  return problems;
}

/**
 * Returns the hex digits per pixel in a stored row: 2 for up to 255 colors, otherwise 4.
 * A digit value of `0` is transparent and `n` is `palette[n - 1]`.
 */
export function paletteDigits(paletteSize: number): 2 | 4 {
  return paletteSize <= 0xff ? 2 : 4;
}

/**
 * Decodes a stored frame's palette `rows` into pixels.
 *
 * @param rows - The raw rows.
 * @param palette - The document's validated palette.
 * @param width - The artwork width, in pixels.
 * @param height - The artwork height, in pixels.
 * @param field - The rows' path in the document, such as `frames[0].rows`.
 * @returns The pixels, or the first problem found.
 */
function decodeRows(
  rows: unknown,
  palette: readonly PixelColor[],
  width: number,
  height: number,
  field: string,
): { pixels: Pixel[] } | { problem: PixelArtError } {
  if (!Array.isArray(rows) || rows.length !== height)
    return { problem: new PixelArtError('docRowCount', { field, count: height }) };
  const digits = paletteDigits(palette.length);
  const pattern = new RegExp(`^[0-9a-f]{${width * digits}}$`);
  const pixels: Pixel[] = [];
  for (let y = 0; y < height; y++) {
    const row = rows[y];
    const rowField = `${field}[${y}]`;
    if (typeof row !== 'string' || !pattern.test(row))
      return {
        problem: new PixelArtError('docRowDigits', { field: rowField, digits: width * digits }),
      };
    for (let x = 0; x < width; x++) {
      const value = parseInt(row.slice(x * digits, (x + 1) * digits), 16);
      if (value > palette.length)
        return { problem: new PixelArtError('docRowPalette', { field: rowField }) };
      pixels.push(value === 0 ? null : palette[value - 1]);
    }
  }
  return { pixels };
}

/** Returns the problems with an optional document palette, or an empty array if it is valid. */
export function paletteProblems(palette: unknown): PixelArtError[] {
  const field = 'palette';
  if (palette === undefined) return [];
  if (!Array.isArray(palette) || palette.length > MAX_PALETTE)
    return [new PixelArtError('docPaletteSize', { field, max: MAX_PALETTE })];
  if (!palette.every(isPixelColor)) return [new PixelArtError('docPaletteColors', { field })];
  if (new Set(palette).size !== palette.length)
    return [new PixelArtError('docPaletteRepeats', { field })];
  return [];
}

/**
 * Decodes one version 2 frame in `pixels` or `rows` form.
 *
 * @param frame - The raw frame.
 * @param palette - The document's raw palette, already checked by {@link paletteProblems}.
 * @param width - The artwork width, in pixels.
 * @param height - The artwork height, in pixels.
 * @param field - The frame's path in the document, such as `frames[0]`.
 * @returns The frame, or the problems found.
 */
function decodeFrame(
  frame: unknown,
  palette: unknown,
  width: number,
  height: number,
  field: string,
): { frame: PixelFrame } | { problems: PixelArtError[] } {
  if (!isRecord(frame)) return { problems: [new PixelArtError('docFieldObject', { field })] };
  const extra = Object.keys(frame).find((key) => !FRAME_KEYS.includes(key));
  if (extra !== undefined)
    return { problems: [new PixelArtError('docUnknownField', { field: `${field}.${extra}` })] };
  const { delayMs } = frame;
  if (!isFrameDelay(delayMs))
    return {
      problems: [
        new PixelArtError('docInteger', {
          field: `${field}.delayMs`,
          min: 0,
          max: MAX_FRAME_DELAY_MS,
        }),
      ],
    };
  if ((frame.pixels === undefined) === (frame.rows === undefined))
    return {
      problems: [new PixelArtError('docFrameSource', { field, pixels: 'pixels', rows: 'rows' })],
    };
  if (frame.rows !== undefined) {
    const rowsField = `${field}.rows`;
    if (!Array.isArray(palette))
      return { problems: [new PixelArtError('docRowsPalette', { field: rowsField })] };
    const result = decodeRows(frame.rows, palette as PixelColor[], width, height, rowsField);
    if ('problem' in result) return { problems: [result.problem] };
    return { frame: { pixels: Object.freeze(result.pixels), delayMs } };
  }
  const problems = pixelProblems(frame.pixels, width * height, `${field}.pixels`);
  if (problems.length > 0) return { problems };
  return { frame: { pixels: Object.freeze([...(frame.pixels as Pixel[])]), delayMs } };
}

/**
 * Decodes version 2 `frames` in `pixels` or `rows` form.
 *
 * @param record - The raw document, whose `palette` is already checked.
 * @param width - The validated artwork width, in pixels.
 * @param height - The validated artwork height, in pixels.
 * @returns The frames, or the problems with the first invalid frame.
 */
export function frameProblems(
  record: Record<string, unknown>,
  width: number,
  height: number,
): { frames: PixelFrame[] } | { problems: PixelArtError[] } {
  const { frames, palette } = record;
  const field = 'frames';
  if (!Array.isArray(frames) || frames.length === 0 || frames.length > MAX_FRAMES)
    return { problems: [new PixelArtError('docFrameCount', { field, min: 1, max: MAX_FRAMES })] };
  if (frames.length * width * height > MAX_DOCUMENT_PIXELS)
    return { problems: [new PixelArtError('docFramePixels', { field, max: MAX_DOCUMENT_PIXELS })] };
  const decoded: PixelFrame[] = [];
  for (let index = 0; index < frames.length; index++) {
    const result = decodeFrame(frames[index], palette, width, height, `${field}[${index}]`);
    if ('problems' in result) return result;
    decoded.push(result.frame);
  }
  return { frames: decoded };
}
