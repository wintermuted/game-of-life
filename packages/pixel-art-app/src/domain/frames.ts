import {
  MAX_DOCUMENT_PIXELS,
  MAX_FRAMES,
  Pixel,
  PixelDocument,
  PixelFrame,
  assertPixelDocument,
} from './document';
export { maxFramesFor } from './documentLimits';

// Pure frame operations. Each returns a new validated document (or the same instance when
// nothing changes), so the editor history records them like any other edit.

/**
 * Returns whether another frame can be added to a document without passing
 * {@link MAX_FRAMES} or {@link MAX_DOCUMENT_PIXELS}. Spritesheet documents can't add frames.
 */
export function canAddFrame(document: PixelDocument): boolean {
  return (
    !document.sheet &&
    document.frames.length < MAX_FRAMES &&
    (document.frames.length + 1) * document.width * document.height <= MAX_DOCUMENT_PIXELS
  );
}

/** Returns a validated copy of a document with its frames replaced. */
function withFrames(document: PixelDocument, frames: PixelFrame[]): PixelDocument {
  return assertPixelDocument({ ...document, frames });
}

/**
 * Returns the frame at a 0-based index.
 *
 * @throws `RangeError` if the frame does not exist.
 */
function frameAt(document: PixelDocument, index: number): PixelFrame {
  const frame = document.frames[index];
  if (!frame) throw new RangeError(`Frame ${index} does not exist.`);
  return frame;
}

/**
 * Inserts a transparent frame after the frame at a 0-based `index`, keeping that frame's delay.
 *
 * @throws `RangeError` if the frame does not exist.
 */
export function insertBlankFrame(document: PixelDocument, index: number): PixelDocument {
  const delayMs = frameAt(document, index).delayMs;
  const blank: PixelFrame = {
    pixels: new Array<Pixel>(document.width * document.height).fill(null),
    delayMs,
  };
  const frames = [...document.frames];
  frames.splice(index + 1, 0, blank);
  return withFrames(document, frames);
}

/**
 * Inserts a copy of the frame at a 0-based `index` directly after it.
 *
 * @throws `RangeError` if the frame does not exist.
 */
export function duplicateFrame(document: PixelDocument, index: number): PixelDocument {
  const frames = [...document.frames];
  frames.splice(index + 1, 0, frameAt(document, index));
  return withFrames(document, frames);
}

/**
 * Removes the frame at a 0-based `index`.
 *
 * @throws `RangeError` if the frame does not exist or is the only frame.
 */
export function deleteFrame(document: PixelDocument, index: number): PixelDocument {
  frameAt(document, index);
  if (document.frames.length === 1) throw new RangeError('Artwork must keep at least one frame.');
  return withFrames(
    document,
    document.frames.filter((_, at) => at !== index),
  );
}

/**
 * Moves a frame so that it ends up at another position.
 *
 * @param document - The document to change.
 * @param from - The 0-based index of the frame to move.
 * @param to - The 0-based index the frame has after the move.
 * @returns The changed document, or `document` itself when `from` equals `to`.
 * @throws `RangeError` if either index does not name an existing frame.
 */
export function moveFrame(document: PixelDocument, from: number, to: number): PixelDocument {
  frameAt(document, from);
  frameAt(document, to);
  if (from === to) return document;
  const frames = [...document.frames];
  const [moved] = frames.splice(from, 1);
  frames.splice(to, 0, moved);
  return withFrames(document, frames);
}

/**
 * Sets how long one frame shows.
 *
 * @param document - The document to change.
 * @param index - The 0-based frame index.
 * @param delayMs - The new delay, in milliseconds.
 * @returns The changed document, or `document` itself when the delay is unchanged.
 * @throws `RangeError` if the frame does not exist.
 */
export function setFrameDelay(
  document: PixelDocument,
  index: number,
  delayMs: number,
): PixelDocument {
  const frame = frameAt(document, index);
  if (frame.delayMs === delayMs) return document;
  return withFrames(
    document,
    document.frames.map((existing, at) => (at === index ? { ...existing, delayMs } : existing)),
  );
}

/**
 * Sets every frame's delay, in milliseconds.
 *
 * @returns The changed document, or `document` itself when every delay already matches.
 */
export function setAllFrameDelays(document: PixelDocument, delayMs: number): PixelDocument {
  if (document.frames.every((frame) => frame.delayMs === delayMs)) return document;
  return withFrames(
    document,
    document.frames.map((frame) => ({ ...frame, delayMs })),
  );
}

/**
 * Sets how many times the animation plays; `0` loops forever.
 *
 * @returns The changed document, or `document` itself when the count is unchanged.
 */
export function setPlays(document: PixelDocument, plays: number): PixelDocument {
  if (document.plays === plays) return document;
  return assertPixelDocument({ ...document, plays });
}

/**
 * Returns the frame to show after an undo or redo: the first one whose pixels or delay
 * differ, clamped to the last frame of `after` when the frame count changed.
 *
 * @returns The 0-based frame index, or `null` if no frame differs.
 */
export function changedFrame(before: PixelDocument, after: PixelDocument): number | null {
  if (before.frames.length !== after.frames.length)
    return Math.min(after.frames.length - 1, firstDifference(before, after));
  const index = firstDifference(before, after);
  return index < after.frames.length ? index : null;
}

/** Returns whether two frames have the same delay and pixels. */
function sameFrame(a: PixelFrame, b: PixelFrame): boolean {
  return (
    a.delayMs === b.delayMs &&
    (a.pixels === b.pixels ||
      (a.pixels.length === b.pixels.length &&
        a.pixels.every((pixel, index) => pixel === b.pixels[index])))
  );
}

/**
 * Returns the 0-based index of the first frame that differs between two documents, or the
 * shorter frame count if none does.
 */
function firstDifference(before: PixelDocument, after: PixelDocument): number {
  let index = 0;
  while (
    index < before.frames.length &&
    index < after.frames.length &&
    sameFrame(before.frames[index], after.frames[index])
  )
    index++;
  return index;
}
