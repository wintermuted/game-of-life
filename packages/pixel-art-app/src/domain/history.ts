import { Pixel, PixelDocument, assertPixelDocument, isInBounds, pixelIndex } from './document';

export const HISTORY_LIMIT = 200;

export interface PixelChange {
  x: number;
  y: number;
  color: Pixel;
}

export interface EditorHistory {
  past: readonly PixelDocument[];
  present: PixelDocument;
  future: readonly PixelDocument[];
  strokeBase: PixelDocument | null;
}

// Returns the same document instance when nothing changes so callers can detect no-op strokes.
export function applyPixels(
  document: PixelDocument,
  changes: readonly PixelChange[],
): PixelDocument {
  let pixels: Pixel[] | null = null;
  for (const { x, y, color } of changes) {
    if (!isInBounds(document, x, y)) continue;
    const index = pixelIndex(document, x, y);
    const current = pixels ? pixels[index] : document.pixels[index];
    if (current === color) continue;
    pixels ??= [...document.pixels];
    pixels[index] = color;
  }
  return pixels ? assertPixelDocument({ ...document, pixels }) : document;
}

export function createHistory(document: PixelDocument): EditorHistory {
  return { past: [], present: document, future: [], strokeBase: null };
}

export function beginStroke(history: EditorHistory): EditorHistory {
  if (history.strokeBase) return history;
  return { ...history, strokeBase: history.present };
}

export function paintStroke(
  history: EditorHistory,
  changes: readonly PixelChange[],
): EditorHistory {
  if (!history.strokeBase) return history;
  const present = applyPixels(history.present, changes);
  return present === history.present ? history : { ...history, present };
}

export function endStroke(history: EditorHistory): EditorHistory {
  const base = history.strokeBase;
  if (!base) return history;
  if (base === history.present) return { ...history, strokeBase: null };
  return {
    past: [...history.past, base].slice(-HISTORY_LIMIT),
    present: history.present,
    future: [],
    strokeBase: null,
  };
}

export function commitDocument(history: EditorHistory, next: PixelDocument): EditorHistory {
  const settled = endStroke(history);
  if (next === settled.present) return settled;
  return {
    past: [...settled.past, settled.present].slice(-HISTORY_LIMIT),
    present: next,
    future: [],
    strokeBase: null,
  };
}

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

export function canUndo(history: EditorHistory): boolean {
  return (
    history.past.length > 0 || (!!history.strokeBase && history.strokeBase !== history.present)
  );
}

export function canRedo(history: EditorHistory): boolean {
  return history.future.length > 0;
}
