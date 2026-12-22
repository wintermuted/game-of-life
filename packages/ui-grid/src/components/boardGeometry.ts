import type { LifeGrid } from '@game-of-life/core';
import type { HoveredCell } from './useCanvasDrawing';

/** A board position parsed from an `"x,y"` coordinate key. */
export interface ParsedCoordinate {
  /** The column, increasing to the right. */
  x: number;
  /** The row, increasing upward. */
  y: number;
}

/** The part of the board the canvas shows. */
export interface BoardViewport {
  /** The number of cell columns on the canvas. */
  columns: number;
  /** The number of cell rows on the canvas. */
  rows: number;
  /** The horizontal pan, in cells; positive moves right. */
  offsetX: number;
  /** The vertical pan, in cells; positive moves down. */
  offsetY: number;
}

/** Parses an `"x,y"` key, or returns `null` if a part isn't a number. */
export function parseCoordinateKey(coordinate: string): ParsedCoordinate | null {
  const [xString, yString] = coordinate.split(',');
  const x = Number(xString);
  const y = Number(yString);

  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    return null;
  }

  return { x, y };
}

/** Returns the smallest rectangle around a grid's cells, or `null` if empty. */
export function getGridBounds(
  grid: LifeGrid,
): { minX: number; maxX: number; minY: number; maxY: number } | null {
  const coordinates = Object.keys(grid)
    .map(parseCoordinateKey)
    .filter((entry): entry is ParsedCoordinate => entry !== null);

  if (coordinates.length === 0) return null;

  return coordinates.reduce(
    (bounds, coordinate) => ({
      minX: Math.min(bounds.minX, coordinate.x),
      maxX: Math.max(bounds.maxX, coordinate.x),
      minY: Math.min(bounds.minY, coordinate.y),
      maxY: Math.max(bounds.maxY, coordinate.y),
    }),
    {
      minX: coordinates[0].x,
      maxX: coordinates[0].x,
      minY: coordinates[0].y,
      maxY: coordinates[0].y,
    },
  );
}

/**
 * Returns where a board cell falls on the canvas. The board origin sits at the canvas center,
 * shifted by the viewport's pan.
 *
 * @returns The cell's canvas column and row, which may be off the canvas, or `null` if the key
 * isn't valid.
 */
export function toCanvasCell(coordinate: string, viewport: BoardViewport): HoveredCell | null {
  const parsed = parseCoordinateKey(coordinate);
  if (!parsed) return null;

  const halfCols = Math.floor(viewport.columns / 2);
  const halfRows = Math.floor(viewport.rows / 2);

  return {
    canvasRowIndex: parsed.x + halfCols - viewport.offsetX,
    canvasColumnIndex: halfRows - 1 - parsed.y - viewport.offsetY,
    coordinate,
  };
}

/** Returns the board cell drawn at a 0-based canvas column and row. */
export function fromCanvasIndices(
  canvasRowIndex: number,
  canvasColumnIndex: number,
  viewport: BoardViewport,
): HoveredCell {
  const halfCols = Math.floor(viewport.columns / 2);
  const halfRows = Math.floor(viewport.rows / 2);
  const x = canvasRowIndex - halfCols + viewport.offsetX;
  const y = halfRows - 1 - canvasColumnIndex - viewport.offsetY;

  return { canvasRowIndex, canvasColumnIndex, coordinate: `${x},${y}` };
}

/** Returns whether a canvas cell is inside the canvas. */
export function isOnCanvas(cell: HoveredCell | null, viewport: BoardViewport): boolean {
  return (
    cell !== null &&
    cell.canvasRowIndex >= 0 &&
    cell.canvasColumnIndex >= 0 &&
    cell.canvasRowIndex < viewport.columns &&
    cell.canvasColumnIndex < viewport.rows
  );
}

/** Returns the cell itself if the canvas shows it, otherwise the nearest cell at the canvas edge. */
export function clampToCanvas(cell: HoveredCell, viewport: BoardViewport): HoveredCell {
  if (isOnCanvas(cell, viewport)) return cell;

  return fromCanvasIndices(
    Math.min(Math.max(cell.canvasRowIndex, 0), viewport.columns - 1),
    Math.min(Math.max(cell.canvasColumnIndex, 0), viewport.rows - 1),
    viewport,
  );
}

/**
 * Returns the cell a keyboard cursor starts on: the origin when the canvas shows it, otherwise
 * the cell at the canvas center.
 */
export function getStartCoordinate(viewport: BoardViewport): string {
  if (isOnCanvas(toCanvasCell('0,0', viewport), viewport)) return '0,0';

  return fromCanvasIndices(
    Math.floor(viewport.columns / 2),
    Math.floor(viewport.rows / 2),
    viewport,
  ).coordinate;
}
