import { toNumber, forEach } from 'lodash';
import { LifeGrid } from '@game-of-life/core';

/**
 * Returns the viewport column for a board `x` coordinate, with board `x = 0` at the viewport's
 * middle column.
 *
 * @param x - The board `x` coordinate, as a numeric string.
 * @param gridSize - The viewport width, in cells.
 * @param offsetX - How far the view is panned right, in cells. Defaults to `0`.
 * @returns The 0-based column, which can be outside the viewport, or `NaN` if `x` is not numeric.
 */
export function handleXCoord(x: string, gridSize: number, offsetX: number = 0): number {
  const xNumber = toNumber(x);
  const half = Math.floor(gridSize / 2);
  return xNumber + half - offsetX;
}

/**
 * Returns the viewport row for a board `y` coordinate, where board `y` increases upward and rows
 * increase downward.
 *
 * Board `y = 0` maps to the row just above the viewport's middle, `gridSize / 2 - 1` rounded down.
 *
 * @param y - The board `y` coordinate, as a numeric string.
 * @param gridSize - The viewport height, in cells.
 * @param offsetY - The number of rows to subtract from the result. Defaults to `0`.
 * @returns The 0-based row, which can be outside the viewport, or `NaN` if `y` is not numeric.
 */
export function handleYCoord(y: string, gridSize: number, offsetY: number = 0): number {
  const yNumber = toNumber(y);
  const half = Math.floor(gridSize / 2);
  return half - 1 - yNumber - offsetY;
}

/**
 * Returns a copy of a board grid keyed by viewport `"column,row"` instead of board `"x,y"`.
 *
 * Cells are mapped with {@link handleXCoord} and {@link handleYCoord}. Cells outside the viewport
 * are kept, with out-of-range keys.
 *
 * @param grid - The board grid to translate.
 * @param gridWidth - The viewport width, in cells.
 * @param gridHeight - The viewport height, in cells.
 * @param offsetX - The horizontal pan passed to {@link handleXCoord}. Defaults to `0`.
 * @param offsetY - The vertical pan passed to {@link handleYCoord}. Defaults to `0`.
 */
export function translateGridToViewport(
  grid: LifeGrid,
  gridWidth: number,
  gridHeight: number,
  offsetX: number = 0,
  offsetY: number = 0,
): LifeGrid {
  const translatedGrid: LifeGrid = {} as LifeGrid;

  forEach(grid, (entry, key) => {
    const [x, y] = key.split(',');
    const xOffset = handleXCoord(x, gridWidth, offsetX);
    const yOffset = handleYCoord(y, gridHeight, offsetY);
    const newKey = `${xOffset},${yOffset}`;
    translatedGrid[newKey] = entry;
  });

  return translatedGrid;
}

/**
 * Returns a copy of a board grid keyed by viewport `"column,row"`, for a square viewport.
 *
 * @param grid - The board grid to translate.
 * @param gridSize - The viewport width and height, in cells.
 * @param offsetX - The horizontal pan passed to {@link handleXCoord}. Defaults to `0`.
 * @param offsetY - The vertical pan passed to {@link handleYCoord}. Defaults to `0`.
 */
export function translateGrid(
  grid: LifeGrid,
  gridSize: number,
  offsetX: number = 0,
  offsetY: number = 0,
): LifeGrid {
  return translateGridToViewport(grid, gridSize, gridSize, offsetX, offsetY);
}
