// Generic cell-canvas helpers shared by the Life grid and other cell editors.
// Must stay free of Life/engine types so non-simulation apps can import them.

/** The default space between neighboring cells, in pixels. */
export const CELL_GAP = 1;

/** The 0-based column and row of a cell on a canvas. */
export interface CellIndex {
  /** The 0-based column, counted from the left. */
  column: number;
  /** The 0-based row, counted from the top. */
  row: number;
}

/** The size and spacing of the square cells on a canvas. */
export interface CellLayout {
  /** The width and height of each cell, in pixels. */
  cellSize: number;
  /** The space between cells, in pixels. Defaults to {@link CELL_GAP}. */
  gap?: number;
}

/** Returns the distance from one cell's origin to the next, in pixels. */
export function getCellStride({ cellSize, gap = CELL_GAP }: CellLayout): number {
  return cellSize + gap;
}

/**
 * Returns the left or top edge of a cell, in pixels.
 *
 * @param index - The 0-based column or row of the cell.
 * @param layout - The size and spacing of the cells.
 * @returns The x position for a column, or the y position for a row.
 */
export function getCellOrigin(index: number, layout: CellLayout): number {
  return index * getCellStride(layout);
}

/**
 * Returns the width or height, in pixels, that a run of cells covers,
 * without a trailing gap.
 *
 * @param count - The number of cells. Zero or less gives `0`.
 * @param layout - The size and spacing of the cells.
 * @returns The size in pixels.
 */
export function getCanvasExtent(count: number, layout: CellLayout): number {
  const gap = layout.gap ?? CELL_GAP;
  return count <= 0 ? 0 : count * getCellStride(layout) - gap;
}

/**
 * Returns the cell under a point on the canvas.
 *
 * A point in the gap after a cell counts as that cell.
 *
 * @param x - The horizontal position, in pixels from the canvas's left edge.
 * @param y - The vertical position, in pixels from the canvas's top edge.
 * @param columns - The number of columns on the canvas.
 * @param rows - The number of rows on the canvas.
 * @param layout - The size and spacing of the cells.
 * @returns The cell, or `null` if the point is off the grid or not finite.
 */
export function hitTestCell(
  x: number,
  y: number,
  columns: number,
  rows: number,
  layout: CellLayout,
): CellIndex | null {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  const stride = getCellStride(layout);
  const column = Math.floor(x / stride);
  const row = Math.floor(y / stride);
  if (column < 0 || row < 0 || column >= columns || row >= rows) return null;
  return { column, row };
}

/**
 * Fills one cell on a canvas with a color.
 *
 * Sets the context's `fillStyle` to `color` and leaves it set.
 */
export function fillCell(
  ctx: CanvasRenderingContext2D,
  column: number,
  row: number,
  color: string,
  layout: CellLayout,
): void {
  ctx.fillStyle = color;
  ctx.fillRect(
    getCellOrigin(column, layout),
    getCellOrigin(row, layout),
    layout.cellSize,
    layout.cellSize,
  );
}

/**
 * Returns the cells on a straight line between two cells, with no gaps.
 *
 * @returns The cells in order from `from` to `to`, including both ends.
 */
export function getCellsAlongLine(from: CellIndex, to: CellIndex): CellIndex[] {
  const cells: CellIndex[] = [];
  let { column, row } = from;
  const deltaColumn = Math.abs(to.column - column);
  const deltaRow = -Math.abs(to.row - row);
  const stepColumn = column < to.column ? 1 : -1;
  const stepRow = row < to.row ? 1 : -1;
  let error = deltaColumn + deltaRow;
  for (;;) {
    cells.push({ column, row });
    if (column === to.column && row === to.row) return cells;
    const doubled = 2 * error;
    if (doubled >= deltaRow) {
      error += deltaRow;
      column += stepColumn;
    }
    if (doubled <= deltaColumn) {
      error += deltaColumn;
      row += stepRow;
    }
  }
}
