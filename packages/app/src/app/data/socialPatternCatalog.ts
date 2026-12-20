import { createLifeGrid, type LifeGrid } from '@game-of-life/core';

/** A demo user pattern seeded into the Explore catalog. */
export interface SocialCatalogPattern {
  /** The pattern name. */
  name: string;
  /** The catalog category. */
  category: string;
  /** Always `user`: seeded patterns appear as user-made. */
  source: 'user';
  /** The demo user shown as the pattern's creator. */
  creatorName: string;
  /** The demo favorite count. */
  favoriteCount: number;
  /** The demo fork count. */
  forkCount: number;
  /** The pattern's live cells. */
  grid: LifeGrid;
}

/** The demo user patterns shown in Explore alongside the built-in patterns. */
export const seededUserPatterns: SocialCatalogPattern[] = [
  {
    name: 'Signal Weave',
    category: 'User Creations',
    source: 'user',
    creatorName: 'James Nyeholt',
    favoriteCount: 21,
    forkCount: 8,
    grid: createLifeGrid({
      '-2,0': true,
      '-1,0': true,
      '0,0': true,
      '1,1': true,
      '2,2': true,
      '2,-2': true,
      '3,1': true,
      '3,-1': true,
      '4,0': true,
      '5,0': true,
    }),
  },
  {
    name: 'Twin Lantern',
    category: 'User Creations',
    source: 'user',
    creatorName: 'Anika Shah',
    favoriteCount: 16,
    forkCount: 5,
    grid: createLifeGrid({
      '-3,-1': true,
      '-3,0': true,
      '-2,-2': true,
      '-2,1': true,
      '-1,-2': true,
      '-1,1': true,
      '1,-1': true,
      '1,0': true,
      '2,-2': true,
      '2,1': true,
      '3,-2': true,
      '3,1': true,
    }),
  },
  {
    name: 'Orbit Stack',
    category: 'User Creations',
    source: 'user',
    creatorName: 'Leo Martinez',
    favoriteCount: 14,
    forkCount: 4,
    grid: createLifeGrid({
      '-2,-2': true,
      '-2,-1': true,
      '-1,-2': true,
      '-1,-1': true,
      '0,1': true,
      '1,2': true,
      '2,0': true,
      '2,1': true,
      '3,1': true,
      '4,2': true,
      '4,3': true,
      '5,2': true,
    }),
  },
];
