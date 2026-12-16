import { getCanvasExtent, getCellOrigin, getCellsAlongLine, hitTestCell } from './canvas';

describe('generic cell canvas geometry', () => {
  test('keeps the Life grid one-pixel gap stride and supports gapless layouts', () => {
    expect(getCellOrigin(3, { cellSize: 10 })).toBe(33);
    expect(getCellOrigin(3, { cellSize: 8, gap: 0 })).toBe(24);
    expect(getCanvasExtent(4, { cellSize: 10 })).toBe(43);
    expect(getCanvasExtent(4, { cellSize: 8, gap: 0 })).toBe(32);
  });

  test('hit-tests cells, including the gap, and rejects points outside the bounds', () => {
    const layout = { cellSize: 10 };
    expect(hitTestCell(0, 0, 3, 2, layout)).toStrictEqual({ column: 0, row: 0 });
    expect(hitTestCell(10.5, 21, 3, 2, layout)).toStrictEqual({ column: 0, row: 1 });
    expect(hitTestCell(32, 0, 3, 2, layout)).toStrictEqual({ column: 2, row: 0 });
    expect(hitTestCell(33, 0, 3, 2, layout)).toBeNull();
    expect(hitTestCell(-1, 0, 3, 2, layout)).toBeNull();
    expect(hitTestCell(0, 22, 3, 2, layout)).toBeNull();
    expect(hitTestCell(Number.NaN, 0, 3, 2, layout)).toBeNull();
  });

  test('fills gaps between distant pointer samples with a continuous line of cells', () => {
    expect(getCellsAlongLine({ column: 0, row: 0 }, { column: 3, row: 1 })).toStrictEqual([
      { column: 0, row: 0 },
      { column: 1, row: 0 },
      { column: 2, row: 1 },
      { column: 3, row: 1 },
    ]);
    expect(getCellsAlongLine({ column: 2, row: 2 }, { column: 2, row: 2 })).toStrictEqual([
      { column: 2, row: 2 },
    ]);
    expect(getCellsAlongLine({ column: 1, row: 3 }, { column: 1, row: 0 })).toHaveLength(4);
  });
});
