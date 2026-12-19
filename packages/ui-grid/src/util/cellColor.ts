import { getCellColor, isLiveCell } from '@game-of-life/core';
import { ColorPalette } from '@game-of-life/ui';

/**
 * Returns the CSS color to fill a cell with.
 *
 * @param cellColor - The cell's value from a `LifeGrid`. A hex color means the
 * cell is alive; anything else, including `undefined`, means it is dead.
 * @param _palette - Not used. Dead cells always get the built-in colors.
 * @param isDark - Whether the dark theme is on. Defaults to the light theme.
 * @returns The live cell's color, or the theme's dead cell color.
 */
export function getCellFillColor(
  cellColor: string | undefined,
  _palette?: ColorPalette,
  isDark?: boolean,
): string {
  if (isLiveCell(cellColor)) {
    return getCellColor(cellColor);
  }

  return isDark ? '#161b22' : '#ebedf0';
}
