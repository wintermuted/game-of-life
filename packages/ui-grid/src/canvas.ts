// Generic cell-canvas helpers shared by the Life grid and other cell editors.
// Must stay free of Life/engine types so non-simulation apps can import them.

export const CELL_GAP = 1;

export interface CellIndex {
  column: number;
  row: number;
}

export interface CellLayout {
  cellSize: number;
  gap?: number;
}

export function getCellStride({ cellSize, gap = CELL_GAP }: CellLayout): number {
  return cellSize + gap;
}

export function getCellOrigin(index: number, layout: CellLayout): number {
  return index * getCellStride(layout);
}

export function getCanvasExtent(count: number, layout: CellLayout): number {
  const gap = layout.gap ?? CELL_GAP;
  return count <= 0 ? 0 : count * getCellStride(layout) - gap;
}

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
