import { rPentomino, LifeGrid, GameRules, DEFAULT_RULES, patterns } from '@game-of-life/core';
import { getGridFromURL } from '@game-of-life/util';
import { getSavedBoards } from '@game-of-life/api';
import { cloneGameRules, getImplementedRulesetById } from './playgroundRules';
/**
 * Returns a string that is equal for two grids exactly when they have the same
 * cells with the same values.
 */
export function getGridSignature(grid: LifeGrid): string {
  const keys = Object.keys(grid).sort();
  return keys.map((key) => `${key}:${grid[key]}`).join('|');
}

/** Returns the `pattern` query parameter of the current URL, or `null`. */
export function getPatternHashFromURL(): string | null {
  const params = new URLSearchParams(window.location.search);
  return params.get('pattern');
}

/** Returns the `board` query parameter of the current URL, or `null`. */
export function getBoardIdFromURL(): string | null {
  const params = new URLSearchParams(window.location.search);
  return params.get('board');
}

/** Returns the `catalog` query parameter of the current URL, or `null`. */
export function getCatalogPatternNameFromURL(): string | null {
  const params = new URLSearchParams(window.location.search);
  return params.get('catalog');
}

/**
 * Sets or, when `patternName` is `null` or empty, removes the `catalog` query
 * parameter by replacing the current history entry.
 */
export function updateCatalogPatternInURL(patternName: string | null): void {
  const url = new URL(window.location.href);
  if (patternName) {
    url.searchParams.set('catalog', patternName);
  } else {
    url.searchParams.delete('catalog');
  }
  window.history.replaceState({}, '', url.toString());
}

/**
 * Returns whether the rules should start locked for the board in the URL.
 *
 * A saved board matching the `board` or `pattern` parameter uses its stored
 * setting, defaulting to locked. Otherwise the rules start locked only when
 * the URL's grid matches a built-in pattern.
 */
export function getInitialRulesLocked(): boolean {
  const boardId = getBoardIdFromURL();
  const patternHash = getPatternHashFromURL();
  const routeKey = boardId ?? patternHash;
  const savedBoard = routeKey
    ? getSavedBoards().find((entry) => (entry.boardId ?? entry.hash) === routeKey)
    : undefined;

  if (savedBoard) {
    return savedBoard.rulesLocked ?? true;
  }

  const routeGrid = getGridFromURL();
  return routeGrid
    ? patterns.some((pattern) => getGridSignature(pattern.grid) === getGridSignature(routeGrid))
    : false;
}

/** Returns whether the current URL asks for edit mode (`mode=edit`). */
export function getEditModeFromURL(): boolean {
  const params = new URLSearchParams(window.location.search);
  return params.get('mode') === 'edit';
}

/**
 * Returns a copy of the rules for the implemented ruleset named by the URL's
 * `ruleset` parameter, or of the default rules if it is missing or unknown.
 */
export function getRulesetFromURL(): GameRules {
  const params = new URLSearchParams(window.location.search);
  const rulesetId = params.get('ruleset');
  const ruleset = rulesetId ? getImplementedRulesetById(rulesetId) : undefined;
  return cloneGameRules(ruleset?.rules ?? DEFAULT_RULES);
}

/**
 * Turns a creator name into a URL slug: lowercase, without characters other
 * than letters, digits, spaces and hyphens, and with spaces as hyphens.
 *
 * @example
 * ```ts
 * toCreatorSlug('Ada Lovelace!'); // "ada-lovelace"
 * ```
 */
export function toCreatorSlug(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-');
}

/**
 * Returns the play link for a board's grid.
 *
 * @param hash - The encoded grid for the `pattern` parameter.
 * @param boardId - The saved board's id. It is added as `board` only when it differs from `hash`.
 * @returns A path such as `/play?pattern=abc`.
 */
export function getBoardHref(hash: string, boardId?: string): string {
  const params = new URLSearchParams();
  params.set('pattern', hash);
  if (boardId && boardId !== hash) {
    params.set('board', boardId);
  }
  return `/play?${params.toString()}`;
}

/** The pattern the playground starts with when the URL has no grid. */
export const baseGame = rPentomino;
