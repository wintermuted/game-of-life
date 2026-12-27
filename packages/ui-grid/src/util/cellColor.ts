import { getCellColor, isLiveCell } from '@game-of-life/core';
import { ColorPalette } from '@game-of-life/ui';

/**
 * Returns the CSS color to fill a cell with.
 *
 * @param cellColor - The cell's value from a `LifeGrid`. A hex color means the
 * cell is alive; anything else, including `undefined`, means it is dead.
 * @param palette - The palette that colors dead cells. When omitted, dead cells
 * get the built-in colors and the center cells look like the rest.
 * @param isDark - Whether the dark theme is on. Defaults to the light theme.
 * @param isCenter - Whether the cell is one of the four that meet at the board's
 * origin, where the axes cross. Defaults to `false`.
 * @returns The live cell's color, or the theme's dead or center cell color.
 */
export function getCellFillColor(
  cellColor: string | undefined,
  palette?: ColorPalette,
  isDark?: boolean,
  isCenter = false,
): string {
  if (isLiveCell(cellColor)) {
    return getCellColor(cellColor);
  }

  if (!palette) {
    return isDark ? '#161b22' : '#ebedf0';
  }

  if (isCenter) {
    return isDark ? palette.centerCellDark : palette.centerCell;
  }

  return isDark ? palette.deadCellDark : palette.deadCell;
}
