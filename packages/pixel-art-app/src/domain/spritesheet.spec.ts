import {
  assertPixelDocument,
  parsePixelDocument,
  serializePixelDocument,
  validatePixelDocument,
} from './document';
import { applyPixels } from './history';
import {
  makeSheetGrid,
  sheetAnimationFrames,
  sheetCell,
  sheetCellAt,
  sliceSheet,
} from './spritesheet';

const settings = { width: 2, height: 1, marginX: 1, marginY: 1, gapX: 1, gapY: 1 };

describe('spritesheet slicing', () => {
  test('hit-tests complete cells only, excluding margins, spacing and partial edges', () => {
    const grid = makeSheetGrid(8, 6, settings);
    expect(sheetCellAt(grid, 1, 1)).toBe(1);
    expect(sheetCellAt(grid, 5.9, 3.9)).toBe(4);
    for (const [x, y] of [
      [0, 1],
      [1, 0],
      [3, 1],
      [1, 2],
      [6, 3],
      [4, 4],
      [8, 6],
    ]) {
      expect(sheetCellAt(grid, x, y)).toBeNull();
    }
  });

  describe('editable sheet documents', () => {
    const width = 130;
    const height = 6;
    const pixels = Array<string | null>(width * height).fill(null);
    pixels[0] = '#abcdef'; // artwork outside the grid
    pixels[width + 4] = '#550000';
    const clips = [
      { name: 'Walk', first: 1, last: 2, delayMs: 125, plays: 0 },
      { name: 'Idle', first: 44, last: 45, delayMs: 250, plays: 1 },
    ];
    const input = {
      format: 'game-of-life.pixel-art',
      version: 2,
      id: 'sheet-000001',
      name: 'Sheet',
      width,
      height,
      plays: 0,
      frames: [{ delayMs: 100, pixels }],
      sheet: { grid: settings, animations: clips },
    };

    test('round-trips the entire sheet and samples live clip pixels after edits', () => {
      const sheet = assertPixelDocument(input);
      const painted = applyPixels(sheet, 0, [{ x: 1, y: 1, color: '#0000ff' }]);
      const reopened = parsePixelDocument(serializePixelDocument(painted));
      expect(reopened).toStrictEqual(painted);
      expect(reopened.frames[0].pixels[0]).toBe('#abcdef');
      const grid = makeSheetGrid(width, height, settings);
      expect(
        sheetAnimationFrames({ width, height, pixels: reopened.frames[0].pixels }, grid, clips[0]),
      ).toStrictEqual([
        { pixels: ['#0000ff', null], delayMs: 125 },
        { pixels: ['#550000', null], delayMs: 125 },
      ]);
    });

    test('keeps regular artwork limits while rejecting malformed sheet and clip data', () => {
      expect(() => assertPixelDocument({ ...input, sheet: undefined })).toThrow(/width must be/);
      expect(() => assertPixelDocument({ ...input, width: 513 })).toThrow(/width must be/);
      expect(() =>
        assertPixelDocument({ ...input, frames: [...input.frames, ...input.frames] }),
      ).toThrow(/exactly one bitmap/);
      expect(() =>
        assertPixelDocument({
          ...input,
          sheet: { grid: settings, animations: [{ ...clips[0], last: 999 }] },
        }),
      ).toThrow(/in order/);
      expect(() =>
        assertPixelDocument({
          ...input,
          sheet: { grid: settings, animations: [clips[0], { ...clips[1], name: 'walk' }] },
        }),
      ).toThrow(/distinct/);
    });

    test.each([
      ['a non-object sheet', [], 'docFieldObject', { field: 'sheet' }],
      ['an unknown sheet field', { ...input.sheet, x: 1 }, 'docUnknownField', { field: 'sheet.x' }],
      [
        'an unknown grid field',
        { ...input.sheet, grid: { ...settings, x: 1 } },
        'docUnknownField',
        { field: 'sheet.grid.x' },
      ],
      [
        'non-numeric grid settings',
        { ...input.sheet, grid: { ...settings, gapX: '1' } },
        'docSheetNumbers',
        { field: 'sheet.grid' },
      ],
      [
        'a non-object animation',
        { ...input.sheet, animations: [clips[0], 'Idle'] },
        'docFieldObject',
        { field: 'sheet.animations[1]' },
      ],
    ])('names the field of %s', (_label, sheet, key, values) => {
      const result = validatePixelDocument({ ...input, sheet });
      expect(result.ok).toBe(false);
      if (!result.ok)
        expect(
          result.problems.map((problem) => ({ key: problem.key, values: problem.values })),
        ).toStrictEqual([{ key, values }]);
    });
  });

  test('reads asymmetric cells in row order and excludes incomplete edges', () => {
    const grid = makeSheetGrid(8, 6, settings);
    expect(grid).toMatchObject({ columns: 2, rows: 2, unusedX: 1, unusedY: 1 });
    const data = new Uint8ClampedArray(8 * 6 * 4);
    data.set([255, 0, 0, 255, 0, 255, 0, 255], (8 + 4) * 4);
    data.set([0, 0, 255, 255], (8 * 3 + 1) * 4);

    expect(sliceSheet({ width: 8, data }, grid, 2, 4)).toStrictEqual({
      hasPartialAlpha: false,
      frames: [
        { pixels: ['#ff0000', '#00ff00'], delayMs: 100 },
        { pixels: ['#0000ff', null], delayMs: 100 },
        { pixels: [null, null], delayMs: 100 },
      ],
    });
  });

  test('only flags partial alpha within selected cells and converts at 50% opacity', () => {
    const grid = makeSheetGrid(6, 1, { ...settings, marginX: 0, marginY: 0, gapX: 0 });
    const data = new Uint8ClampedArray([
      0, 0, 0, 255, 255, 255, 255, 0, 255, 0, 0, 127, 0, 255, 0, 128, 0, 0, 255, 255, 255, 255, 255,
      255,
    ]);
    expect(sliceSheet({ width: 6, data }, grid, 1, 1).hasPartialAlpha).toBe(false);
    expect(sliceSheet({ width: 6, data }, grid, 2, 2)).toStrictEqual({
      hasPartialAlpha: true,
      frames: [{ pixels: [null, '#00ff00'], delayMs: 100 }],
    });
  });

  test('rejects invalid grids, ranges and selections over the document budget', () => {
    expect(() => makeSheetGrid(2, 2, settings)).toThrow('No complete frames fit');
    const grid = makeSheetGrid(128 * 17, 128, {
      width: 128,
      height: 128,
      marginX: 0,
      marginY: 0,
      gapX: 0,
      gapY: 0,
    });
    const image = { width: 128 * 17, data: new Uint8ClampedArray(128 * 128 * 17 * 4) };
    expect(sheetCell(grid, 17)).toStrictEqual({ x: 2048, y: 0 });
    expect(() => sliceSheet(image, grid, 2, 1)).toThrow('in order');
    expect(() => sliceSheet(image, grid, 1, 18)).toThrow('from 1 to 17');
    expect(() => sliceSheet(image, grid, 1, 17)).toThrow('at most 16 frames');
    expect(sliceSheet(image, grid, 1, 16).frames).toHaveLength(16);
  });
});
