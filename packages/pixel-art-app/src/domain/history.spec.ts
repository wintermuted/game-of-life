import { createPixelDocument } from './document';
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
    const painted = applyPixels(base, [{ x: 1, y: 2, color: '#123456' }]);
    expect(painted.pixels[9]).toBe('#123456');
    expect(base.pixels[9]).toBeNull();
    expect(applyPixels(painted, [{ x: 1, y: 2, color: '#123456' }])).toBe(painted);
    expect(applyPixels(base, [{ x: 4, y: 0, color: '#123456' }])).toBe(base);
  });

  test('records exactly one undo entry per stroke, however many pixels it touches', () => {
    let history = beginStroke(createHistory(base));
    for (let x = 0; x < 4; x++) history = paintStroke(history, [{ x, y: 0, color: '#ff0000' }]);
    history = endStroke(history);
    expect(history.past).toHaveLength(1);
    history = endStroke(paintStroke(beginStroke(history), [{ x: 0, y: 1, color: '#00ff00' }]));
    expect(history.past).toHaveLength(2);

    history = undo(history);
    expect(history.present.pixels[4]).toBeNull();
    expect(history.present.pixels[3]).toBe('#ff0000');
    history = undo(history);
    expect(history.present).toBe(base);
    expect(canUndo(history)).toBe(false);
    history = redo(history);
    expect(history.present.pixels.slice(0, 4)).toStrictEqual(Array(4).fill('#ff0000'));
    expect(canRedo(history)).toBe(true);
  });

  test('ignores strokes that change nothing and clears redo after a new stroke', () => {
    let history = endStroke(beginStroke(createHistory(base)));
    expect(history.past).toHaveLength(0);
    history = endStroke(paintStroke(beginStroke(history), [{ x: 0, y: 0, color: '#ff0000' }]));
    history = undo(history);
    history = endStroke(paintStroke(beginStroke(history), [{ x: 1, y: 0, color: '#0000ff' }]));
    expect(canRedo(history)).toBe(false);
    expect(history.past).toHaveLength(1);
  });

  test('ignores paint outside an active stroke', () => {
    const history = createHistory(base);
    expect(paintStroke(history, [{ x: 0, y: 0, color: '#ff0000' }])).toBe(history);
  });
});
