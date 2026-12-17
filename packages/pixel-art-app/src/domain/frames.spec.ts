import { MAX_DOCUMENT_PIXELS, MAX_FRAMES, PixelDocument, createPixelDocument } from './document';
import {
  canAddFrame,
  changedFrame,
  deleteFrame,
  duplicateFrame,
  insertBlankFrame,
  maxFramesFor,
  moveFrame,
  setAllFrameDelays,
  setFrameDelay,
  setPlays,
} from './frames';
import { applyPixels } from './history';

const ID = 'doc-00000001';

function paint(document: PixelDocument, frame: number, color: string): PixelDocument {
  return applyPixels(document, frame, [{ x: 0, y: 0, color }]);
}

function firstPixels(document: PixelDocument): (string | null)[] {
  return document.frames.map((frame) => frame.pixels[0]);
}

const base = paint(
  createPixelDocument({ id: ID, name: 'Frames', width: 2, height: 2 }),
  0,
  '#ff0000',
);

describe('frame operations', () => {
  test('inserts blank and duplicate frames after the chosen one', () => {
    const delayed = setFrameDelay(base, 0, 250);
    const blank = insertBlankFrame(delayed, 0);
    expect(firstPixels(blank)).toStrictEqual(['#ff0000', null]);
    expect(blank.frames[1].delayMs).toBe(250);
    const copy = duplicateFrame(paint(blank, 1, '#00ff00'), 0);
    expect(firstPixels(copy)).toStrictEqual(['#ff0000', '#ff0000', '#00ff00']);
    expect(() => duplicateFrame(base, 1)).toThrow(RangeError);
  });

  test('deletes frames but always keeps one', () => {
    const two = paint(insertBlankFrame(base, 0), 1, '#00ff00');
    expect(firstPixels(deleteFrame(two, 0))).toStrictEqual(['#00ff00']);
    expect(() => deleteFrame(base, 0)).toThrow(/at least one frame/);
  });

  test('moves frames and returns the same document for no-op edits', () => {
    let document = paint(insertBlankFrame(base, 0), 1, '#00ff00');
    document = paint(insertBlankFrame(document, 1), 2, '#0000ff');
    expect(firstPixels(moveFrame(document, 0, 2))).toStrictEqual(['#00ff00', '#0000ff', '#ff0000']);
    expect(firstPixels(moveFrame(document, 2, 0))).toStrictEqual(['#0000ff', '#ff0000', '#00ff00']);
    expect(moveFrame(document, 1, 1)).toBe(document);
    expect(setFrameDelay(document, 0, 100)).toBe(document);
    expect(setPlays(document, 0)).toBe(document);
    expect(() => moveFrame(document, 0, 3)).toThrow(RangeError);
  });

  test('validates delays and play counts', () => {
    const two = insertBlankFrame(base, 0);
    expect(setAllFrameDelays(two, 40).frames.map((frame) => frame.delayMs)).toStrictEqual([40, 40]);
    expect(setPlays(two, 3).plays).toBe(3);
    expect(() => setFrameDelay(two, 0, -1)).toThrow(/delayMs/);
    expect(() => setPlays(two, 1.5)).toThrow(/plays/);
  });

  test('limits frames by count and total pixels', () => {
    let small = base;
    while (canAddFrame(small)) small = insertBlankFrame(small, 0);
    expect(small.frames).toHaveLength(MAX_FRAMES);
    expect(() => insertBlankFrame(small, 0)).toThrow(/frames/);
    const big = createPixelDocument({ id: ID, name: 'Big', width: 128, height: 128 });
    expect(maxFramesFor(big)).toBe(MAX_DOCUMENT_PIXELS / (128 * 128));
    expect(maxFramesFor(base)).toBe(MAX_FRAMES);
  });

  test('finds the frame an undo or redo changed', () => {
    const two = insertBlankFrame(base, 0);
    const painted = paint(two, 1, '#00ff00');
    expect(changedFrame(two, painted)).toBe(1);
    expect(changedFrame(painted, two)).toBe(1);
    expect(changedFrame(base, two)).toBe(1);
    expect(changedFrame(two, base)).toBe(0);
    expect(changedFrame(two, setPlays(two, 2))).toBeNull();
  });
});
