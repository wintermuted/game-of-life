import { LifeGrid } from '../interfaces';
import { createLiveCell, createLifeGrid, isLiveCell } from './cells';

/**
 * Parses a string of coordinates into a {@link LifeGrid}.
 *
 * Supports these formats:
 * - JSON: `{ "x,y": "#22c55e", "x2,y2": true }`. Each value must be `true` or a six-digit hex
 *   color; `true` cells get {@link DEFAULT_LIVE_CELL_COLOR}.
 * - Coordinate list: integers separated by whitespace and/or commas, read as `x,y` pairs, such as
 *   `1,0 2,0`, `1 0 2 0` or one `x,y` pair per line. Every cell gets
 *   {@link DEFAULT_LIVE_CELL_COLOR}.
 *
 * @param input - The text to parse. Leading and trailing whitespace is ignored.
 * @returns A new grid with the parsed live cells.
 * @throws `Error` if the input is empty or has no coordinates.
 * @throws `Error` if JSON input is invalid JSON, has a key that is not an `x,y` pair of integers or
 * has a value that is not `true` or a hex color.
 * @throws `Error` if a coordinate list has an odd number of values or a value that is not an
 * integer.
 */
export function parseCoordinates(input: string): LifeGrid {
  const trimmedInput = input.trim();

  if (!trimmedInput) {
    throw new Error('Input cannot be empty');
  }

  // Try parsing as JSON first
  if (trimmedInput.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmedInput);
      // Validate that all keys are valid coordinate strings
      const seed: Record<string, boolean | string> = {};
      for (const key in parsed) {
        if (!isValidCoordinate(key)) {
          throw new Error(`Invalid coordinate format: ${key}`);
        }

        const value = parsed[key];
        if (value !== true && !isLiveCell(value)) {
          throw new Error(`Invalid cell value at: ${key}`);
        }

        seed[key] = value;
      }
      const grid = createLifeGrid(seed);
      if (Object.keys(grid).length === 0) {
        throw new Error('No valid coordinates found in JSON');
      }
      return grid;
    } catch (e) {
      if (e instanceof SyntaxError) {
        throw new Error('Invalid JSON format');
      }
      throw e;
    }
  }

  // Try parsing as coordinate list (space, newline, or comma separated)
  // Split on whitespace and/or commas to get individual numbers
  // Examples: "1 0 2 0" → ["1", "0", "2", "0"]
  //           "1,0,2,0" → ["1", "0", "2", "0"]
  //           "1,0 2,0" → ["1", "0", "2", "0"]
  const grid: LifeGrid = {};
  const coordinates = trimmedInput.split(/[\s,]+/).filter((s) => s.length > 0);

  // Process coordinates in pairs (x, y)
  for (let i = 0; i < coordinates.length; i += 2) {
    if (i + 1 >= coordinates.length) {
      throw new Error('Coordinates must come in x,y pairs');
    }

    const x = coordinates[i];
    const y = coordinates[i + 1];

    // Validate that x and y are integers
    if (!isInteger(x) || !isInteger(y)) {
      throw new Error(`Invalid coordinate: ${x},${y} - coordinates must be integers`);
    }

    const coord = `${x},${y}`;
    grid[coord] = createLiveCell();
  }

  if (Object.keys(grid).length === 0) {
    throw new Error('No valid coordinates found');
  }

  return grid;
}

/** Returns whether a string is a coordinate made of two integers in `"x,y"` format. */
function isValidCoordinate(coord: string): boolean {
  const parts = coord.split(',');
  if (parts.length !== 2) {
    return false;
  }
  return isInteger(parts[0]) && isInteger(parts[1]);
}

/**
 * Returns whether a string, ignoring surrounding whitespace, converts to an integer with `Number`.
 *
 * Negative numbers count, as do forms such as `1.0`, `1e2` and `0x1F`.
 */
function isInteger(str: string): boolean {
  const trimmed = str.trim();
  if (trimmed.length === 0) {
    return false;
  }
  const num = Number(trimmed);
  return Number.isInteger(num);
}
