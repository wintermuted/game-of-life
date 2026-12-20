import { getCellColor, getNeighborCoordinates, LifeGrid } from '@game-of-life/core';
import { parseCoordinateKey, getGridBounds } from './gridGeometry';
/** A stamp's rotation, in degrees. */
export type StampRotation = 0 | 90 | 180 | 270;

/**
 * Returns a copy of a grid with another grid stamped onto it, centered on a coordinate.
 *
 * The center of the added grid's bounds, rounded down, lands on `targetCoordinate`. Added cells
 * replace any cells already there.
 *
 * @param baseGrid - The grid to stamp onto. It is not changed.
 * @param additionGrid - The cells to add.
 * @param targetCoordinate - Where to center the added cells, as an `"x,y"` key.
 * @returns The merged grid, or `baseGrid` itself if `targetCoordinate` is invalid or
 * `additionGrid` is empty.
 */
export function mergeGridAtCoordinate(
  baseGrid: LifeGrid,
  additionGrid: LifeGrid,
  targetCoordinate: string,
): LifeGrid {
  const target = parseCoordinateKey(targetCoordinate);
  const bounds = getGridBounds(additionGrid);

  if (!target || !bounds) {
    return baseGrid;
  }

  const anchorX = Math.floor((bounds.minX + bounds.maxX) / 2);
  const anchorY = Math.floor((bounds.minY + bounds.maxY) / 2);
  const deltaX = target.x - anchorX;
  const deltaY = target.y - anchorY;
  const nextGrid = { ...baseGrid };

  for (const key of Object.keys(additionGrid)) {
    const parsed = parseCoordinateKey(key);
    if (!parsed) continue;

    nextGrid[`${parsed.x + deltaX},${parsed.y + deltaY}`] = additionGrid[key];
  }

  return nextGrid;
}

/** Returns a copy of a grid with every cell set to one color. */
export function tintGridCells(grid: LifeGrid, color: string): LifeGrid {
  const tintedGrid: LifeGrid = {} as LifeGrid;

  for (const coordinate of Object.keys(grid)) {
    tintedGrid[coordinate] = color;
  }

  return tintedGrid;
}

/**
 * Returns the coordinates of the live cells connected to a cell, including diagonally, that have
 * the same color.
 *
 * @param grid - The grid to search.
 * @param startCoordinate - The `"x,y"` key of the cell to start from.
 * @returns The region's coordinates, starting with `startCoordinate`, or an empty array if there
 * is no cell at `startCoordinate`.
 */
export function getContiguousLiveRegionByColor(grid: LifeGrid, startCoordinate: string): string[] {
  const startCell = grid[startCoordinate];
  if (!startCell) {
    return [];
  }

  const targetColor = getCellColor(startCell);
  const queue: string[] = [startCoordinate];
  const visited = new Set<string>();
  const region: string[] = [];

  while (queue.length > 0) {
    const coordinate = queue.shift();
    if (!coordinate || visited.has(coordinate)) {
      continue;
    }

    visited.add(coordinate);
    const cell = grid[coordinate];
    if (!cell || getCellColor(cell) !== targetColor) {
      continue;
    }

    region.push(coordinate);
    for (const neighbor of getNeighborCoordinates(coordinate)) {
      if (!visited.has(neighbor)) {
        queue.push(neighbor);
      }
    }
  }

  return region;
}

/**
 * Returns a grid rotated around the center of its bounds, rounded down.
 *
 * Each quarter turn moves a cell at offset `(dx, dy)` from the center to `(dy, -dx)`, which is
 * clockwise when `y` increases upward.
 *
 * @param grid - The grid to rotate. It is not changed.
 * @param rotation - The angle to rotate by, in degrees.
 * @returns A new rotated grid, or `grid` itself when `rotation` is `0` or the grid is empty.
 */
export function rotateGridAroundBoundsCenter(grid: LifeGrid, rotation: StampRotation): LifeGrid {
  if (rotation === 0) {
    return grid;
  }

  const bounds = getGridBounds(grid);
  if (!bounds) {
    return grid;
  }

  const anchorX = Math.floor((bounds.minX + bounds.maxX) / 2);
  const anchorY = Math.floor((bounds.minY + bounds.maxY) / 2);
  const quarterTurns = rotation / 90;
  const rotatedGrid: LifeGrid = {} as LifeGrid;

  for (const coordinate of Object.keys(grid)) {
    const parsed = parseCoordinateKey(coordinate);
    if (!parsed) continue;

    const dx = parsed.x - anchorX;
    const dy = parsed.y - anchorY;
    let rotatedX = dx;
    let rotatedY = dy;

    if (quarterTurns === 1) {
      rotatedX = dy;
      rotatedY = -dx;
    } else if (quarterTurns === 2) {
      rotatedX = -dx;
      rotatedY = -dy;
    } else if (quarterTurns === 3) {
      rotatedX = -dy;
      rotatedY = dx;
    }

    const nextX = anchorX + rotatedX;
    const nextY = anchorY + rotatedY;
    rotatedGrid[`${nextX},${nextY}`] = grid[coordinate];
  }

  return rotatedGrid;
}

/** Returns the rotation 90 degrees further clockwise, wrapping from `270` to `0`. */
export function rotateStampRotationClockwise(rotation: StampRotation): StampRotation {
  if (rotation === 0) return 90;
  if (rotation === 90) return 180;
  if (rotation === 180) return 270;
  return 0;
}

/** Returns the rotation 90 degrees further counterclockwise, wrapping from `0` to `270`. */
export function rotateStampRotationCounterClockwise(rotation: StampRotation): StampRotation {
  if (rotation === 0) return 270;
  if (rotation === 270) return 180;
  if (rotation === 180) return 90;
  return 0;
}
