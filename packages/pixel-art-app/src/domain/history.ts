import { PixelArtError } from '../i18n/PixelArtError';
import {
  MAX_DOCUMENT_PIXELS,
  Pixel,
  PixelDocument,
  PixelDocumentError,
  isInBounds,
  isPixelColor,
  pixelIndex,
} from './document';

/** The most undo steps an editor history keeps for normal artwork. */
export const HISTORY_LIMIT = 200;

/**
 * Returns the most undo steps to keep for a document. Spritesheets keep fewer, so the
 * pixels held by the history stay bounded.
 */
function historyLimit(document: PixelDocument): number {
  // Sheet strokes copy a larger bitmap than a normal frame. Bound retained pixels as well as steps.
  return document.sheet
    ? Math.min(
        HISTORY_LIMIT,
        Math.floor((16 * MAX_DOCUMENT_PIXELS) / (document.width * document.height)),
      )
    : HISTORY_LIMIT;
}

/** A request to set one pixel of a frame. */
export interface PixelChange {
  /** The 0-based column, from the left. */
  x: number;
  /** The 0-based row, from the top. */
  y: number;
  /** The new color, or `null` to make the pixel transparent. */
  color: Pixel;
}

/**
 * The undo and redo state of the editor.
 *
 * While a stroke is in progress, `present` holds the stroke's edits and `strokeBase` the
 * document from before it, so the whole stroke becomes one undo step.
 */
export interface EditorHistory {
  /** Earlier documents, oldest first. */
  past: readonly PixelDocument[];
  /** The current document. */
  present: PixelDocument;
  /** Undone documents, the next one to redo first. */
  future: readonly PixelDocument[];
  /** The document from before the current stroke, or `null` when no stroke is in progress. */
  strokeBase: PixelDocument | null;
}

/**
 * Sets pixels of one frame, skipping changes that are out of bounds or already match.
 *
 * Only the written colors are checked; the rest of the document is assumed to be valid.
 *
 * @param document - The document to change.
 * @param frameIndex - The 0-based frame index. An index with no frame changes nothing.
 * @param changes - The pixels to set, applied in order.
 * @returns The changed document, or `document` itself when nothing changes, so callers can
 * detect no-op strokes.
 * @throws `PixelDocumentError` if a change that would apply has an invalid color.
 */
export function applyPixels(
  document: PixelDocument,
  frameIndex: number,
  changes: readonly PixelChange[],
): PixelDocument {
  const frame = document.frames[frameIndex];
  if (!frame) return document;
  let pixels: Pixel[] | null = null;
  for (const { x, y, color } of changes) {
    if (!isInBounds(document, x, y)) continue;
    const index = pixelIndex(document, x, y);
    const current = pixels ? pixels[index] : frame.pixels[index];
    if (current === color) continue;
    if (color !== null && !isPixelColor(color))
      throw new PixelDocumentError([new PixelArtError('docPixelColor', { field: 'color' })]);
    pixels ??= [...frame.pixels];
    pixels[index] = color;
  }
  if (!pixels) return document;
  const painted = Object.freeze(pixels);
  // Only the written colors need checking; every other field is copied from a valid document.
  const frames = document.frames.map((existing, index) =>
    index === frameIndex ? { ...existing, pixels: painted } : existing,
  );
  return { ...document, frames: Object.freeze(frames) };
}

/** Creates a history with no undo or redo steps. */
export function createHistory(document: PixelDocument): EditorHistory {
  return { past: [], present: document, future: [], strokeBase: null };
}

/** Starts a stroke, or returns `history` unchanged if one is already in progress. */
export function beginStroke(history: EditorHistory): EditorHistory {
  if (history.strokeBase) return history;
  return { ...history, strokeBase: history.present };
}

/**
 * Applies pixel changes to the current stroke with {@link applyPixels}.
 *
 * @returns The updated history, or `history` itself when no stroke is in progress or
 * nothing changes.
 */
export function paintStroke(
  history: EditorHistory,
  frameIndex: number,
  changes: readonly PixelChange[],
): EditorHistory {
  if (!history.strokeBase) return history;
  const present = applyPixels(history.present, frameIndex, changes);
  return present === history.present ? history : { ...history, present };
}

/**
 * Ends the current stroke, recording it as one undo step if it changed anything and
 * clearing the redo steps.
 *
 * @returns The updated history, or `history` itself when no stroke is in progress.
 */
export function endStroke(history: EditorHistory): EditorHistory {
  const base = history.strokeBase;
  if (!base) return history;
  if (base === history.present) return { ...history, strokeBase: null };
  return {
    past: [...history.past, base].slice(-historyLimit(history.present)),
    present: history.present,
    future: [],
    strokeBase: null,
  };
}

/**
 * Ends any stroke, then makes `next` the current document as a new undo step and clears
 * the redo steps. Does nothing more when `next` is already the current document.
 */
export function commitDocument(history: EditorHistory, next: PixelDocument): EditorHistory {
  const settled = endStroke(history);
  if (next === settled.present) return settled;
  return {
    past: [...settled.past, settled.present].slice(-historyLimit(next)),
    present: next,
    future: [],
    strokeBase: null,
  };
}

/** Ends any stroke, then steps back to the previous document if there is one. */
export function undo(history: EditorHistory): EditorHistory {
  const settled = endStroke(history);
  const previous = settled.past[settled.past.length - 1];
  if (!previous) return settled;
  return {
    past: settled.past.slice(0, -1),
    present: previous,
    future: [settled.present, ...settled.future],
    strokeBase: null,
  };
}

/** Ends any stroke, then steps forward to the next undone document if there is one. */
export function redo(history: EditorHistory): EditorHistory {
  const settled = endStroke(history);
  const [next, ...future] = settled.future;
  if (!next) return settled;
  return {
    past: [...settled.past, settled.present].slice(-HISTORY_LIMIT),
    present: next,
    future,
    strokeBase: null,
  };
}

/** Returns whether there is an undo step, counting a stroke in progress that changed pixels. */
export function canUndo(history: EditorHistory): boolean {
  return (
    history.past.length > 0 || (!!history.strokeBase && history.strokeBase !== history.present)
  );
}

/** Returns whether there is a redo step. */
export function canRedo(history: EditorHistory): boolean {
  return history.future.length > 0;
}
