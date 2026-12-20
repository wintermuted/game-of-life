import {
  createLifeGrid,
  gosperGliderGun,
  simkinGliderGun,
  LifeGrid,
  patterns,
} from '@game-of-life/core';

/** A pattern shown on the landing page. */
export interface LandingShowcasePattern {
  /** The pattern's display name. */
  name: string;
  /** The pattern's live cells, roughly centered on the origin. */
  grid: LifeGrid;
  /** The ID of the ruleset the pattern runs under. */
  rulesetId: string;
  /** The name shown as the pattern's author. */
  author: string;
}

const SYSTEM_AUTHOR = 'System';
const STANDARD_RULESET_ID = 'standard';

/**
 * Returns a copy of a grid with every cell moved by an offset, in cells.
 * Entries whose keys aren't `x,y` numbers are dropped.
 */
function offsetGrid(grid: LifeGrid, offsetX: number, offsetY: number): LifeGrid {
  const result: Record<string, boolean | string> = {};

  for (const [coordinate, value] of Object.entries(grid)) {
    const [xRaw, yRaw] = coordinate.split(',');
    const x = Number(xRaw);
    const y = Number(yRaw);
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;

    result[`${x + offsetX},${y + offsetY}`] = value;
  }

  return createLifeGrid(result);
}

/** A Gosper and a Simkin glider gun placed side by side. */
export const LANDING_SHOWCASE_GRID: LifeGrid = createLifeGrid({
  ...offsetGrid(gosperGliderGun, -38, -7),
  ...offsetGrid(simkinGliderGun, 15, -4),
});

const METHUSELAH_SHOWCASES: LandingShowcasePattern[] = patterns
  .filter((pattern) => pattern.category === 'Methuselah')
  .map(({ name, grid, rulesetId = STANDARD_RULESET_ID }) => ({
    name,
    grid,
    rulesetId,
    author: SYSTEM_AUTHOR,
  }));

const ALTERNATE_RULESET_SHOWCASES: LandingShowcasePattern[] = patterns
  .filter((pattern) => pattern.rulesetId && pattern.rulesetId !== STANDARD_RULESET_ID)
  .map(({ name, grid, rulesetId }) => ({
    name,
    grid,
    rulesetId: rulesetId ?? STANDARD_RULESET_ID,
    author: SYSTEM_AUTHOR,
  }));

/**
 * The landing page patterns, in rotation order: the glider guns, then the
 * library's methuselahs, then its patterns for other rulesets.
 */
export const LANDING_SHOWCASE_PATTERNS: LandingShowcasePattern[] = [
  {
    name: 'Glider Gun Crossfire',
    grid: LANDING_SHOWCASE_GRID,
    rulesetId: STANDARD_RULESET_ID,
    author: SYSTEM_AUTHOR,
  },
  {
    name: 'Gosper Glider Gun',
    grid: offsetGrid(gosperGliderGun, -18, -5),
    rulesetId: STANDARD_RULESET_ID,
    author: SYSTEM_AUTHOR,
  },
  {
    name: 'Simkin Glider Gun',
    grid: offsetGrid(simkinGliderGun, -16, -7),
    rulesetId: STANDARD_RULESET_ID,
    author: SYSTEM_AUTHOR,
  },
  ...METHUSELAH_SHOWCASES,
  ...ALTERNATE_RULESET_SHOWCASES,
];
