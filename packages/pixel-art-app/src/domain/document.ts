// Pure Pixel Art document model: no React, DOM, or storage dependencies so the
// browser editor and the canvas server share one strict contract.

import { PixelArtError } from '../i18n/PixelArtError';
import {
  MAX_ID_LENGTH,
  MAX_PALETTE,
  MIN_ID_LENGTH,
  PixelDocumentError,
  frameProblems,
  isRecord,
  isValidDocumentId,
  nameProblems,
  paletteDigits,
  paletteProblems,
  pixelProblems,
} from './documentChecks';
import {
  DEFAULT_FRAME_DELAY_MS,
  MAX_DIMENSION,
  MAX_PLAYS,
  MIN_DIMENSION,
  isValidDimension,
  normalizeName,
} from './documentLimits';
import { MAX_EDITABLE_SHEET_SIDE, SheetMetadata, readSheetMetadata } from './spritesheet';

export {
  PixelDocumentError,
  isPixelColor,
  isValidDocumentId,
  paletteDigits,
} from './documentChecks';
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

/**
 * The result of {@link validatePixelDocument}: the valid document, or every problem found, each
 * a message the editor can translate.
 */
export type ValidationResult =
  | { ok: true; document: PixelDocument }
  | { ok: false; problems: PixelArtError[] };

/** Returns the problems with a raw document's fields, format, id, name and dimensions. */
function identityProblems(
  record: Record<string, unknown>,
  keys: string[],
  maxDimension: number,
): PixelArtError[] {
  const problems: PixelArtError[] = [];
  for (const key of Object.keys(record))
    if (!keys.includes(key)) problems.push(new PixelArtError('docUnknownField', { field: key }));
  if (record.format !== PIXEL_DOCUMENT_FORMAT)
    problems.push(
      new PixelArtError('docFormat', { field: 'format', expected: PIXEL_DOCUMENT_FORMAT }),
    );
  if (!isValidDocumentId(record.id))
    problems.push(
      new PixelArtError('docId', { field: 'id', min: MIN_ID_LENGTH, max: MAX_ID_LENGTH }),
    );
  problems.push(...nameProblems(record.name));
  for (const field of ['width', 'height'])
    if (!isValidDimension(record[field], maxDimension))
      problems.push(
        new PixelArtError('docInteger', { field, min: MIN_DIMENSION, max: maxDimension }),
      );
  return problems;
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
  if (!isRecord(input)) return { ok: false, problems: [new PixelArtError('docNotObject')] };
  const legacy = input.version === LEGACY_PIXEL_DOCUMENT_VERSION;
  if (!legacy && input.version !== PIXEL_DOCUMENT_VERSION)
    return {
      ok: false,
      problems: [
        new PixelArtError('docVersion', {
          field: 'version',
          legacy: LEGACY_PIXEL_DOCUMENT_VERSION,
          current: PIXEL_DOCUMENT_VERSION,
        }),
      ],
    };
  const { width, height, sheet } = input;
  const maxDimension = !legacy && sheet !== undefined ? MAX_EDITABLE_SHEET_SIDE : MAX_DIMENSION;
  const problems = identityProblems(input, legacy ? LEGACY_KEYS : DOCUMENT_KEYS, maxDimension);
  const sized = isValidDimension(width, maxDimension) && isValidDimension(height, maxDimension);
  if (legacy) {
    problems.push(...pixelProblems(input.pixels, sized ? width * height : null, 'pixels'));
    if (problems.length > 0) return { ok: false, problems };
    const pixels = Object.freeze([...(input.pixels as Pixel[])]);
    return { ok: true, document: build(input, [{ pixels, delayMs: DEFAULT_FRAME_DELAY_MS }], 0) };
  }
  const plays = input.plays ?? 0;
  if (typeof plays !== 'number' || !Number.isInteger(plays) || plays < 0 || plays > MAX_PLAYS)
    problems.push(new PixelArtError('docInteger', { field: 'plays', min: 0, max: MAX_PLAYS }));
  problems.push(...paletteProblems(input.palette));
  if (problems.length > 0 || !sized) return { ok: false, problems };
  let metadata: SheetMetadata | undefined;
  if (sheet !== undefined) {
    if (!Array.isArray(input.frames) || input.frames.length !== 1)
      return { ok: false, problems: [new PixelArtError('docSheetBitmap')] };
    try {
      metadata = readSheetMetadata(sheet, width, height);
    } catch (error) {
      if (!(error instanceof PixelArtError)) throw error;
      return { ok: false, problems: [error] };
    }
  }
  const result = frameProblems(input, width, height);
  if ('problems' in result) return { ok: false, problems: result.problems };
  return { ok: true, document: build(input, result.frames, plays as number, metadata) };
}

/**
 * Returns a value as a valid current-version document, like {@link validatePixelDocument}.
 *
 * @throws `PixelDocumentError` if the value is not a valid document.
 */
export function assertPixelDocument(input: unknown): PixelDocument {
  const result = validatePixelDocument(input);
  if (!result.ok) throw new PixelDocumentError(result.problems);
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
    throw new PixelDocumentError([new PixelArtError('docEditablePalette', { max: MAX_PALETTE })]);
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
    throw new PixelDocumentError([
      new PixelArtError('docFileLength', { max: MAX_DOCUMENT_JSON_LENGTH }),
    ]);
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new PixelDocumentError([new PixelArtError('docNotJson')]);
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
