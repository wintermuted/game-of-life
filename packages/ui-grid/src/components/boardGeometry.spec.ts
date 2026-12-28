import {
  clampToCanvas,
  fromCanvasIndices,
  toCanvasCell,
  type BoardViewport,
} from './boardGeometry';

describe('board geometry canvas indices', () => {
  const viewport: BoardViewport = { columns: 10, rows: 6, offsetX: 0, offsetY: 0 };

  test('names the canvas column after x and the canvas row after y', () => {
    expect(toCanvasCell('2,1', viewport)).toStrictEqual({
      canvasColumnIndex: 7,
      canvasRowIndex: 1,
      coordinate: '2,1',
    });
    expect(fromCanvasIndices(7, 1, viewport)).toStrictEqual({
      canvasColumnIndex: 7,
      canvasRowIndex: 1,
      coordinate: '2,1',
    });
  });

  test('clamps columns to the canvas width and rows to its height', () => {
    expect(
      clampToCanvas({ canvasColumnIndex: 12, canvasRowIndex: -3, coordinate: '7,5' }, viewport),
    ).toStrictEqual({ canvasColumnIndex: 9, canvasRowIndex: 0, coordinate: '4,2' });
  });
});
