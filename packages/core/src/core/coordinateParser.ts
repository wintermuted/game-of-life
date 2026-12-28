import { LifeGrid } from '../interfaces';
import { createLiveCell, createLifeGrid, isLiveCell } from './cells';
import { normalizeCoordinateKey } from './coordinates';

/** Why {@link parseCoordinates} rejected its input. */
export type CoordinateParseErrorCode =
  | 'empty'
  | 'invalidCoordinateFormat'
  | 'invalidCellValue'
  | 'noCoordinatesInJson'
  | 'invalidJson'
  | 'oddCoordinateCount'
  | 'notInteger'
  | 'noCoordinates';

/**
 * The error {@link parseCoordinates} throws. Its `message` is English, for logs and tests; callers
 * that show the problem to a user translate `code` and `detail` instead.
 */
export class CoordinateParseError extends Error {
  /** Why the input was rejected. */
  readonly code: CoordinateParseErrorCode;
  /** The key, coordinate or value the error is about, for the codes that have one. */
  readonly detail?: string;

  /**
   * Creates the error.
   *
   * @param code - Why the input was rejected.
   * @param message - The English description.
   * @param detail - The key, coordinate or value the error is about. When omitted, there is none.
   */
  constructor(code: CoordinateParseErrorCode, message: string, detail?: string) {
    super(message);
    this.name = 'CoordinateParseError';
    this.code = code;
    this.detail = detail;
  }
}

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
 * Integers are whole decimal numbers with an optional sign. Keys are written without `+` signs,
 * leading zeros, spaces or `-0`, so `+01,-0` becomes `"1,0"`.
 *
 * @param input - The text to parse. Leading and trailing whitespace is ignored.
 * @returns A new grid with the parsed live cells.
 * @throws `CoordinateParseError` if the input is empty or has no coordinates.
 * @throws `CoordinateParseError` if JSON input is invalid JSON, has a key that is not an `x,y` pair
 * of integers or has a value that is not `true` or a hex color.
 * @throws `CoordinateParseError` if a coordinate list has an odd number of values or a value that
 * is not an integer, such as `1.5`, `1.0`, `1e2` or `0x1`.
 */
export function parseCoordinates(input: string): LifeGrid {
  const trimmedInput = input.trim();

  if (!trimmedInput) {
    throw new CoordinateParseError('empty', 'Input cannot be empty');
  }

  // Try parsing as JSON first
  if (trimmedInput.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmedInput);
      // Validate that all keys are valid coordinate strings
      const seed: Record<string, boolean | string> = {};
      for (const key in parsed) {
        const coordinate = normalizeCoordinateKey(key);
        if (!coordinate) {
          throw new CoordinateParseError(
            'invalidCoordinateFormat',
            `Invalid coordinate format: ${key}`,
            key,
          );
        }

        const value = parsed[key];
        if (value !== true && !isLiveCell(value)) {
          throw new CoordinateParseError('invalidCellValue', `Invalid cell value at: ${key}`, key);
        }

        seed[coordinate] = value;
      }
      const grid = createLifeGrid(seed);
      if (Object.keys(grid).length === 0) {
        throw new CoordinateParseError('noCoordinatesInJson', 'No valid coordinates found in JSON');
      }
      return grid;
    } catch (e) {
      if (e instanceof SyntaxError) {
        throw new CoordinateParseError('invalidJson', 'Invalid JSON format');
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
      throw new CoordinateParseError('oddCoordinateCount', 'Coordinates must come in x,y pairs');
    }

    const pair = `${coordinates[i]},${coordinates[i + 1]}`;
    const coordinate = normalizeCoordinateKey(pair);

    // Validate that x and y are integers
    if (!coordinate) {
      throw new CoordinateParseError(
        'notInteger',
        `Invalid coordinate: ${pair} - coordinates must be integers`,
        pair,
      );
    }

    grid[coordinate] = createLiveCell();
  }

  if (Object.keys(grid).length === 0) {
    throw new CoordinateParseError('noCoordinates', 'No valid coordinates found');
  }

  return grid;
}
