import { createLifeGrid } from '../core/cells';

/**
 * Returns a grid from rows of text, where `#` is a live cell and any other character is dead.
 *
 * Row `y` and column `x` are shifted so the grid's center is at `0,0`. All rows should be as long
 * as the first.
 */
function createGridFromRows(rows: string[]) {
  const cells: Record<string, true> = {};
  const xOffset = Math.floor(rows[0].length / 2);
  const yOffset = Math.floor(rows.length / 2);

  rows.forEach((row, y) => {
    [...row].forEach((cell, x) => {
      if (cell === '#') {
        cells[`${x - xOffset},${y - yOffset}`] = true;
      }
    });
  });

  return createLifeGrid(cells);
}

/** A 3 by 3 block centered on `0,0`, used as a seed for the Day & Night ruleset. */
export const dayAndNightSeed = createLifeGrid({
  '-1,-1': true,
  '0,-1': true,
  '1,-1': true,
  '-1,0': true,
  '0,0': true,
  '1,0': true,
  '-1,1': true,
  '0,1': true,
  '1,1': true,
});

/** A ladder centered on `0,0` that grows forever under the Life without Death ruleset. */
export const lifeWithoutDeathSeed = createGridFromRows([
  '#.#.#.#.#.#.#.#.#.#.#.....',
  '#######################...',
  '###.###.###.###.###.###...',
  '##########################',
  '##########################',
  '#.###.###.###.###.###.###.',
  '###.###.###.###.###.###.#.',
  '#########################.',
  '###.###.###.###.###.###.#.',
  '#.###.###.###.###.###.###.',
  '##########################',
  '##########################',
  '###.###.###.###.###.###...',
  '#######################...',
  '#.#.#.#.#.#.#.#.#.#.#.....',
]);
