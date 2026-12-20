import { LifeGrid } from '../interfaces';

/** The hex color given to live cells that have no color of their own. */
export const DEFAULT_LIVE_CELL_COLOR = '#22c55e';
const HEX_COLOR_PATTERN = /^#[0-9a-fA-F]{6}$/;

/**
 * Returns the value stored in a grid for a live cell of a color.
 *
 * The color is not validated.
 *
 * @param color - The cell's hex color. Defaults to {@link DEFAULT_LIVE_CELL_COLOR}.
 */
export function createLiveCell(color: string = DEFAULT_LIVE_CELL_COLOR): string {
  return color;
}

/** Returns whether a grid value is a live cell, meaning a six-digit hex color such as `#22c55e`. */
export function isLiveCell(cell: unknown): cell is string {
  return typeof cell === 'string' && HEX_COLOR_PATTERN.test(cell);
}

/**
 * Returns a cell's color, or a fallback when the value is not a live cell.
 *
 * @param cell - The grid value to read.
 * @param fallback - The color to return when `cell` is not a live cell. Defaults to
 * {@link DEFAULT_LIVE_CELL_COLOR}.
 */
export function getCellColor(cell: unknown, fallback: string = DEFAULT_LIVE_CELL_COLOR): string {
  return isLiveCell(cell) ? cell : fallback;
}

/**
 * Creates a grid from a seed that marks live cells with `true` or a hex color.
 *
 * Entries that are `true` get `defaultColor`, entries that are six-digit hex colors keep their
 * color, and all other entries, such as `false` or invalid colors, are left out.
 *
 * @param seed - The cells to include, keyed by `"x,y"` coordinate.
 * @param defaultColor - The color for `true` entries. It is not validated. Defaults to
 * {@link DEFAULT_LIVE_CELL_COLOR}.
 * @returns A new grid with only the live cells.
 */
export function createLifeGrid(
  seed: Record<string, boolean | string>,
  defaultColor: string = DEFAULT_LIVE_CELL_COLOR,
): LifeGrid {
  const grid: LifeGrid = {};

  for (const [coordinate, value] of Object.entries(seed)) {
    if (value === true) {
      grid[coordinate] = defaultColor;
      continue;
    }

    if (isLiveCell(value)) {
      grid[coordinate] = value;
    }
  }

  return grid;
}
