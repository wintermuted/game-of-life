import { LifeGrid } from '../interfaces';
import { isLiveCell } from './cells';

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
