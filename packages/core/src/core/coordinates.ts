import { LifeGrid } from '../interfaces';
import { isLiveCell } from './cells';

/**
 * Returns an `"x,y"` pair of integers written the way grids store cell keys, with no spaces, `+`
 * signs, leading zeros or `-0`, so `" +01, -0"` becomes `"1,0"`.
 *
 * Each part must be a whole decimal number, optionally signed and surrounded by whitespace, that
 * fits in a safe integer.
 *
 * @returns The key, or `null` if the text is not two such integers separated by one comma, such as
 * `"0"`, `"1,2,3"`, `"a,b"`, `"1.0,2"`, `"1e2,0"` or `"0x1,0"`.
 */
export function normalizeCoordinateKey(key: string): string | null {
  const parts = key.split(',');
  if (parts.length !== 2) return null;

  const [x, y] = parts.map(toKeyInteger);
  return x !== null && y !== null ? `${x},${y}` : null;
}

/**
 * Returns a whole decimal number, ignoring surrounding whitespace, as text without a `+` sign,
 * leading zeros or `-0`.
 *
 * @returns The integer as text, or `null` for anything else, such as `1.0`, `1e2`, `0x1F` or a
 * number too large to hold exactly.
 */
function toKeyInteger(part: string): string | null {
  const trimmed = part.trim();
  if (!/^[+-]?\d+$/.test(trimmed)) return null;

  const value = Number(trimmed);
  return Number.isSafeInteger(value) ? String(value) : null;
}

/** Returns the number of live cells among the eight cells around an `"x,y"` coordinate. */
export function getLiveNeighborCount(coordinate: string, grid: LifeGrid): number {
  return getNeighborCoordinates(coordinate).filter((neighborCoordinate) =>
    isLiveCell(grid[neighborCoordinate]),
  ).length;
}

/**
 * Returns the `"x,y"` coordinates of the cells around a coordinate that are not alive, in the
 * order {@link getNeighborCoordinates} gives.
 */
export function getDeadNeighborCoordinates(coordinate: string, grid: LifeGrid) {
  const deadCells: string[] = [];

  for (const neighborCoordinate of getNeighborCoordinates(coordinate)) {
    const isAlive = isLiveCell(grid[neighborCoordinate]);

    if (!isAlive) {
      deadCells.push(neighborCoordinate);
    }
  }

  return deadCells;
}

/**
 * Returns the `"x,y"` coordinates of the eight cells around an integer `"x,y"` coordinate.
 *
 * The order is north (`y + 1`), south, east (`x + 1`), west, south-west, north-west, south-east
 * and north-east. The grid has no edges, so neighbors can have negative coordinates.
 */
export function getNeighborCoordinates(coordinate: string): string[] {
  const [xCoord, yCoord]: string[] = coordinate.split(',');
  const x = parseInt(xCoord);
  const y = parseInt(yCoord);

  const north = [x, y + 1].join(',');
  const south = [x, y - 1].join(',');
  const east = [x + 1, y].join(',');
  const west = [x - 1, y].join(',');
  const southWest = [x - 1, y - 1].join(',');
  const northWest = [x - 1, y + 1].join(',');
  const southEast = [x + 1, y - 1].join(',');
  const northEast = [x + 1, y + 1].join(',');

  return [north, south, east, west, southWest, northWest, southEast, northEast];
}
