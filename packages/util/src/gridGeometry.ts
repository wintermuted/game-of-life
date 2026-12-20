import { LifeGrid } from '@game-of-life/core';
/** A cell position parsed from an `"x,y"` coordinate key. */
export interface ParsedCoordinate {
  /** The horizontal position. */
  x: number;
  /** The vertical position. */
  y: number;
}

/**
 * Parses an `"x,y"` coordinate key into numbers.
 *
 * @returns The position, or `null` if either part is not a finite number.
 */
export function parseCoordinateKey(coordinate: string): ParsedCoordinate | null {
  const [xString, yString] = coordinate.split(',');
  const x = Number(xString);
  const y = Number(yString);

  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    return null;
  }

  return { x, y };
}

/**
 * Returns the smallest box that contains every cell in a grid.
 *
 * @returns The inclusive minimum and maximum `x` and `y`, or `null` if the grid has no cells with
 * valid coordinates.
 */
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
 * Returns the cells of a grid inside the rectangle between two corners, inclusive.
 *
 * The corners can be given in any order.
 *
 * @param grid - The grid to select from.
 * @param startCoordinate - One corner, as an `"x,y"` key.
 * @param endCoordinate - The opposite corner, as an `"x,y"` key.
 * @returns A new grid with the selected cells, or an empty grid if either corner is invalid.
 */
export function getSelectionGrid(
  grid: LifeGrid,
  startCoordinate: string,
  endCoordinate: string,
): LifeGrid {
  const start = parseCoordinateKey(startCoordinate);
  const end = parseCoordinateKey(endCoordinate);

  if (!start || !end) {
    return {};
  }

  const minX = Math.min(start.x, end.x);
  const maxX = Math.max(start.x, end.x);
  const minY = Math.min(start.y, end.y);
  const maxY = Math.max(start.y, end.y);
  const selectedGrid: LifeGrid = {} as LifeGrid;

  for (const [coordinate, cellColor] of Object.entries(grid)) {
    if (!cellColor) continue;

    const parsed = parseCoordinateKey(coordinate);
    if (!parsed) continue;

    if (parsed.x >= minX && parsed.x <= maxX && parsed.y >= minY && parsed.y <= maxY) {
      selectedGrid[coordinate] = cellColor;
    }
  }

  return selectedGrid;
}
