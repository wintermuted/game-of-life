export const MIN_DIMENSION = 1;
export const MAX_DIMENSION = 128;
export const MAX_NAME_LENGTH = 80;
export const MAX_FRAMES = 64;
export const MAX_DOCUMENT_PIXELS = 16 * MAX_DIMENSION * MAX_DIMENSION;
export const DEFAULT_FRAME_DELAY_MS = 100;
export const MAX_FRAME_DELAY_MS = 655_350;
export const MAX_PLAYS = 65_536;

export function isValidDimension(value: unknown, max = MAX_DIMENSION): value is number {
  return (
    typeof value === 'number' && Number.isInteger(value) && value >= MIN_DIMENSION && value <= max
  );
}

export function isFrameDelay(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= MAX_FRAME_DELAY_MS
  );
}

export function normalizeName(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

export function maxFramesFor({ width, height }: { width: number; height: number }): number {
  return Math.min(MAX_FRAMES, Math.floor(MAX_DOCUMENT_PIXELS / (width * height)));
}
