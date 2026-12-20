import { createLifeGrid } from '../core/cells';

/** A block, a 2 by 2 still life. */
export const block = createLifeGrid({
  '0,0': true,
  '0,1': true,
  '1,0': true,
  '1,1': true,
});

/** A beehive, a six-cell still life. */
export const beehive = createLifeGrid({
  '0,1': true,
  '1,0': true,
  '1,2': true,
  '2,0': true,
  '2,2': true,
  '3,1': true,
});

/** A tub, a four-cell still life. */
export const tub = createLifeGrid({
  '0,1': true,
  '1,0': true,
  '1,2': true,
  '2,1': true,
});

/** A boat, a five-cell still life. */
export const boat = createLifeGrid({
  '0,0': true,
  '0,1': true,
  '1,0': true,
  '1,2': true,
  '2,1': true,
});

/** A loaf, a seven-cell still life. */
export const loaf = createLifeGrid({
  '1,0': true,
  '2,0': true,
  '0,1': true,
  '3,1': true,
  '1,2': true,
  '3,2': true,
  '2,3': true,
});

/** A pond, an eight-cell still life. */
export const pond = createLifeGrid({
  '1,0': true,
  '2,0': true,
  '0,1': true,
  '3,1': true,
  '0,2': true,
  '3,2': true,
  '1,3': true,
  '2,3': true,
});
