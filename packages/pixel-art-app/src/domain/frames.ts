import {
  MAX_DOCUMENT_PIXELS,
  MAX_FRAMES,
  Pixel,
  PixelDocument,
  PixelFrame,
  assertPixelDocument,
} from './document';

// Pure frame operations. Each returns a new validated document (or the same instance when
// nothing changes), so the editor history records them like any other edit.

export function canAddFrame(document: PixelDocument): boolean {
  return (
    document.frames.length < MAX_FRAMES &&
    (document.frames.length + 1) * document.width * document.height <= MAX_DOCUMENT_PIXELS
  );
}

export function maxFramesFor(document: Pick<PixelDocument, 'width' | 'height'>): number {
  return Math.min(MAX_FRAMES, Math.floor(MAX_DOCUMENT_PIXELS / (document.width * document.height)));
}

function withFrames(document: PixelDocument, frames: PixelFrame[]): PixelDocument {
  return assertPixelDocument({ ...document, frames });
}

function frameAt(document: PixelDocument, index: number): PixelFrame {
  const frame = document.frames[index];
  if (!frame) throw new RangeError(`Frame ${index} does not exist.`);
  return frame;
}

// Inserts a transparent frame after `index`, keeping that frame's delay.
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

export function duplicateFrame(document: PixelDocument, index: number): PixelDocument {
  const frames = [...document.frames];
  frames.splice(index + 1, 0, frameAt(document, index));
  return withFrames(document, frames);
}

export function deleteFrame(document: PixelDocument, index: number): PixelDocument {
  frameAt(document, index);
  if (document.frames.length === 1) throw new RangeError('Artwork must keep at least one frame.');
  return withFrames(
    document,
    document.frames.filter((_, at) => at !== index),
  );
}

export function moveFrame(document: PixelDocument, from: number, to: number): PixelDocument {
  frameAt(document, from);
  frameAt(document, to);
  if (from === to) return document;
  const frames = [...document.frames];
  const [moved] = frames.splice(from, 1);
  frames.splice(to, 0, moved);
  return withFrames(document, frames);
}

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

export function setAllFrameDelays(document: PixelDocument, delayMs: number): PixelDocument {
  if (document.frames.every((frame) => frame.delayMs === delayMs)) return document;
  return withFrames(
    document,
    document.frames.map((frame) => ({ ...frame, delayMs })),
  );
}

export function setPlays(document: PixelDocument, plays: number): PixelDocument {
  if (document.plays === plays) return document;
  return assertPixelDocument({ ...document, plays });
}

// The frame to show after an undo or redo: the first one whose pixels differ, if any.
export function changedFrame(before: PixelDocument, after: PixelDocument): number | null {
  if (before.frames.length !== after.frames.length)
    return Math.min(after.frames.length - 1, firstDifference(before, after));
  const index = firstDifference(before, after);
  return index < after.frames.length ? index : null;
}

function sameFrame(a: PixelFrame, b: PixelFrame): boolean {
  return (
    a.delayMs === b.delayMs &&
    (a.pixels === b.pixels ||
      (a.pixels.length === b.pixels.length &&
        a.pixels.every((pixel, index) => pixel === b.pixels[index])))
  );
}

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
