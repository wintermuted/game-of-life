import { createLifeGrid, isLiveCell, LifeGrid, normalizeCoordinateKey } from '@game-of-life/core';

/** Encodes a {@link LifeGrid} as base64 JSON for use in URL parameters. */
export function encodeGridToBase64(grid: LifeGrid): string {
  const jsonString = JSON.stringify(grid);
  // Use btoa for base64 encoding in the browser
  return btoa(jsonString);
}

/**
 * Decodes a base64 string from a URL parameter back to a {@link LifeGrid}.
 *
 * Accepts cell values that are hex colors or legacy `true` values, which get
 * {@link DEFAULT_LIVE_CELL_COLOR}. Writes keys the way grids store them, so a key saved as
 * `" 1, 02"` comes back as `"1,2"`. Logs an error to the console when decoding or parsing fails.
 *
 * @returns The grid, or `null` if the string is not base64-encoded JSON of an object, the object is
 * an array, a key is not an `"x,y"` pair of integers as {@link normalizeCoordinateKey} reads them
 * or a cell value is invalid.
 */
export function decodeBase64ToGrid(base64String: string): LifeGrid | null {
  try {
    // Use atob for base64 decoding in the browser
    const jsonString = atob(base64String);
    const grid = JSON.parse(jsonString);

    // Validate that the decoded object is a valid LifeGrid
    if (typeof grid !== 'object' || grid === null || Array.isArray(grid)) {
      return null;
    }

    const seed: Record<string, boolean | string> = {};

    // Validate all keys are coordinates and all values are legacy booleans or color strings
    for (const [key, value] of Object.entries(grid)) {
      const coordinate = normalizeCoordinateKey(key);
      if (!coordinate || (value !== true && !isLiveCell(value))) {
        return null;
      }

      seed[coordinate] = value;
    }

    return createLifeGrid(seed);
  } catch (error) {
    console.error('Failed to decode grid from base64:', error);
    return null;
  }
}

/**
 * Returns the grid encoded in the current page URL's `pattern` query parameter.
 *
 * @returns The grid, or `null` if the parameter is missing or invalid.
 */
export function getGridFromURL(): LifeGrid | null {
  const params = new URLSearchParams(window.location.search);
  const patternParam = params.get('pattern');

  if (!patternParam) {
    return null;
  }

  return decodeBase64ToGrid(patternParam);
}

/**
 * Sets the URL's `pattern` query parameter to a grid without reloading the page.
 *
 * Pushes a new browser history entry.
 */
export function updateURLWithGrid(grid: LifeGrid): void {
  const base64Pattern = encodeGridToBase64(grid);
  const url = new URL(window.location.href);
  url.searchParams.set('pattern', base64Pattern);
  window.history.pushState({}, '', url.toString());
}
