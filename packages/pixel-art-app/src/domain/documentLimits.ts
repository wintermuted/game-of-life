/** The smallest allowed artwork width or height, in pixels. */
export const MIN_DIMENSION = 1;
/** The largest allowed width or height of a normal (non-spritesheet) artwork, in pixels. */
export const MAX_DIMENSION = 128;
/** The longest allowed artwork or animation name, in characters, after normalizing. */
export const MAX_NAME_LENGTH = 80;
/** The most frames one artwork can have. */
export const MAX_FRAMES = 64;
/** The most pixels one artwork can hold across all of its frames. */
export const MAX_DOCUMENT_PIXELS = 16 * MAX_DIMENSION * MAX_DIMENSION;
/** The delay given to new frames, in milliseconds. */
export const DEFAULT_FRAME_DELAY_MS = 100;
/** The longest allowed frame delay, in milliseconds (the GIF maximum). */
export const MAX_FRAME_DELAY_MS = 655_350;
/** The highest allowed play count. A play count of `0` loops forever. */
export const MAX_PLAYS = 65_536;

/**
 * Returns whether a value is a whole-number width or height within the allowed range.
 *
 * @param value - The value to check.
 * @param max - The largest allowed value, in pixels. Defaults to {@link MAX_DIMENSION}.
 */
export function isValidDimension(value: unknown, max = MAX_DIMENSION): value is number {
  return (
    typeof value === 'number' && Number.isInteger(value) && value >= MIN_DIMENSION && value <= max
  );
}

/** Returns whether a value is a whole-number frame delay from `0` to {@link MAX_FRAME_DELAY_MS}. */
export function isFrameDelay(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= MAX_FRAME_DELAY_MS
  );
}

/** Returns a name with surrounding whitespace removed and inner whitespace runs collapsed. */
export function normalizeName(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

/**
 * Returns the most frames an artwork of a given size can have, limited by both
 * {@link MAX_FRAMES} and {@link MAX_DOCUMENT_PIXELS}.
 */
export function maxFramesFor({ width, height }: { width: number; height: number }): number {
  return Math.min(MAX_FRAMES, Math.floor(MAX_DOCUMENT_PIXELS / (width * height)));
}
