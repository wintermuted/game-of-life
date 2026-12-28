import { renderHook } from '@testing-library/react';
import { type ColorPalette, getPaletteById } from '@game-of-life/ui';
import { getCanvasExtent, getCellStride } from '../canvas';
import useCanvasDrawing from './useCanvasDrawing';

const CELL_SIZE = 10;
const SIDE = 4;

// Draws a 4 × 4 board with one live cell at the origin and returns the color each cell was
// filled with, as one array of colors per canvas row from the top.
function drawBoard(palette: ColorPalette | undefined, isDark: boolean): string[][] {
  const stride = getCellStride({ cellSize: CELL_SIZE });
  const fills = new Map<string, string>();
  const ctx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    globalAlpha: 1,
    fillRect(x: number, y: number, width: number, height: number): void {
      const key = `${x / stride},${y / stride}`;
      if (width === CELL_SIZE && height === CELL_SIZE && !fills.has(key)) {
        fills.set(key, this.fillStyle);
      }
    },
    clearRect: () => undefined,
    strokeRect: () => undefined,
    beginPath: () => undefined,
    moveTo: () => undefined,
    lineTo: () => undefined,
    stroke: () => undefined,
    save: () => undefined,
    restore: () => undefined,
    setLineDash: () => undefined,
    rect: () => undefined,
    clip: () => undefined,
  };
  const canvas = { getContext: () => ctx } as unknown as HTMLCanvasElement;
  const extent = getCanvasExtent(SIDE, { cellSize: CELL_SIZE });

  renderHook(() =>
    useCanvasDrawing({
      canvasRef: { current: canvas },
      grid: { '0,0': '#ef4444' },
      calculatedGridColumns: SIDE,
      calculatedGridRows: SIDE,
      cellSize: CELL_SIZE,
      canvasWidth: extent,
      canvasHeight: extent,
      offsetX: 0,
      offsetY: 0,
      palette,
      isDark,
      hoveredCell: null,
      cursorCell: null,
      isEditMode: false,
      activeEditTool: 'pencil',
      stampPattern: null,
      activeDrawColor: '#22c55e',
      birthDeathPreviewGrid: null,
      selectionGrid: null,
      selectionStartCoordinate: null,
      selectionEndCoordinate: null,
      getCanvasPositionFromCoordinate: () => null,
      getStampPreviewCanvasCells: () => [],
    }),
  );

  return Array.from({ length: SIDE }, (_row, row) =>
    Array.from({ length: SIDE }, (_column, column) => fills.get(`${column},${row}`) ?? ''),
  );
}

describe('useCanvasDrawing', () => {
  // The origin cell, (0,0), is the third column of the second row, so the center cells are the
  // second and third columns of the second and third rows.
  test("fills dead cells and the four center cells with the palette's colors", () => {
    const ocean = getPaletteById('ocean');
    const [dead, center, live] = ['#dbeafe', '#93c5fd', '#ef4444'];
    expect(drawBoard(ocean, false)).toStrictEqual([
      [dead, dead, dead, dead],
      [dead, center, live, dead],
      [dead, center, center, dead],
      [dead, dead, dead, dead],
    ]);

    const [deadDark, centerDark] = ['#0a1628', '#0f2040'];
    expect(drawBoard(ocean, true)).toStrictEqual([
      [deadDark, deadDark, deadDark, deadDark],
      [deadDark, centerDark, live, deadDark],
      [deadDark, centerDark, centerDark, deadDark],
      [deadDark, deadDark, deadDark, deadDark],
    ]);
  });

  test('keeps the built-in dead cell color everywhere without a palette', () => {
    const dead = '#ebedf0';
    expect(drawBoard(undefined, false)).toStrictEqual([
      [dead, dead, dead, dead],
      [dead, dead, '#ef4444', dead],
      [dead, dead, dead, dead],
      [dead, dead, dead, dead],
    ]);
  });
});
