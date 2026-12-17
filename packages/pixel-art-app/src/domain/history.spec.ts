import { createPixelDocument } from './document';
import { insertBlankFrame } from './frames';
import {
  applyPixels,
  beginStroke,
  canRedo,
  canUndo,
  createHistory,
  endStroke,
  paintStroke,
  redo,
  undo,
} from './history';

const base = createPixelDocument({ id: 'doc-00000001', name: 'History', width: 4, height: 3 });

describe('stroke history', () => {
  test('applies changes immutably and returns the same instance for no-ops', () => {
    const painted = applyPixels(base, 0, [{ x: 1, y: 2, color: '#123456' }]);
    expect(painted.frames[0].pixels[9]).toBe('#123456');
    expect(base.frames[0].pixels[9]).toBeNull();
    expect(applyPixels(painted, 0, [{ x: 1, y: 2, color: '#123456' }])).toBe(painted);
    expect(applyPixels(base, 0, [{ x: 4, y: 0, color: '#123456' }])).toBe(base);
    expect(applyPixels(base, 1, [{ x: 0, y: 0, color: '#123456' }])).toBe(base);
    expect(() => applyPixels(base, 0, [{ x: 0, y: 0, color: 'red' }])).toThrow(/#rrggbb/);
  });

  test('paints only the chosen frame', () => {
    const two = insertBlankFrame(base, 0);
    const painted = applyPixels(two, 1, [{ x: 0, y: 0, color: '#123456' }]);
    expect(painted.frames[0]).toBe(two.frames[0]);
    expect(painted.frames[1].pixels[0]).toBe('#123456');
    expect(painted.frames[1].delayMs).toBe(two.frames[1].delayMs);
  });

  test('records exactly one undo entry per stroke, however many pixels it touches', () => {
    let history = beginStroke(createHistory(base));
    for (let x = 0; x < 4; x++) history = paintStroke(history, 0, [{ x, y: 0, color: '#ff0000' }]);
    history = endStroke(history);
    expect(history.past).toHaveLength(1);
    history = endStroke(paintStroke(beginStroke(history), 0, [{ x: 0, y: 1, color: '#00ff00' }]));
    expect(history.past).toHaveLength(2);

    history = undo(history);
    expect(history.present.frames[0].pixels[4]).toBeNull();
    expect(history.present.frames[0].pixels[3]).toBe('#ff0000');
    history = undo(history);
    expect(history.present).toBe(base);
    expect(canUndo(history)).toBe(false);
    history = redo(history);
    expect(history.present.frames[0].pixels.slice(0, 4)).toStrictEqual(Array(4).fill('#ff0000'));
    expect(canRedo(history)).toBe(true);
  });

  test('ignores strokes that change nothing and clears redo after a new stroke', () => {
    let history = endStroke(beginStroke(createHistory(base)));
    expect(history.past).toHaveLength(0);
    history = endStroke(paintStroke(beginStroke(history), 0, [{ x: 0, y: 0, color: '#ff0000' }]));
    history = undo(history);
    history = endStroke(paintStroke(beginStroke(history), 0, [{ x: 1, y: 0, color: '#0000ff' }]));
    expect(canRedo(history)).toBe(false);
    expect(history.past).toHaveLength(1);
  });

  test('ignores paint outside an active stroke', () => {
    const history = createHistory(base);
    expect(paintStroke(history, 0, [{ x: 0, y: 0, color: '#ff0000' }])).toBe(history);
  });
});
