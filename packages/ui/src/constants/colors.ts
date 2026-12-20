/** A named set of colors for drawing cells in light and dark themes. */
export interface ColorPalette {
  /** The unique key used to store and look up the palette. */
  id: string;
  /** The display name shown to the user. */
  name: string;
  /** The CSS color of live cells. */
  liveCell: string;
  /** The CSS color of dead cells in the light theme. */
  deadCell: string;
  /** The CSS color of the center cell in the light theme. */
  centerCell: string;
  /** The CSS color of dead cells in the dark theme. */
  deadCellDark: string;
  /** The CSS color of the center cell in the dark theme. */
  centerCellDark: string;
  /** A short description shown as a tooltip. When omitted, `name` is shown. */
  description?: string;
}

/** The palettes the user can choose from. The first one is the fallback. */
export const COLOR_PALETTES: ColorPalette[] = [
  {
    id: 'classic',
    name: 'Classic Green',
    liveCell: '#22c55e',
    deadCell: '#CCCCCC',
    centerCell: '#888888',
    deadCellDark: '#1a1a1a',
    centerCellDark: '#2e2e2e',
    description: 'Traditional green color scheme',
  },
  {
    id: 'github',
    name: 'GitHub Contributions',
    liveCell: '#39d353',
    deadCell: '#ebedf0',
    centerCell: '#9ca3af',
    deadCellDark: '#161b22',
    centerCellDark: '#21262d',
    description: 'GitHub contributions graph inspired palette',
  },
  {
    id: 'ocean',
    name: 'Ocean Blue',
    liveCell: '#3b82f6',
    deadCell: '#dbeafe',
    centerCell: '#93c5fd',
    deadCellDark: '#0a1628',
    centerCellDark: '#0f2040',
    description: 'Cool ocean blue theme',
  },
  {
    id: 'sunset',
    name: 'Sunset Orange',
    liveCell: '#f97316',
    deadCell: '#ffedd5',
    centerCell: '#fdba74',
    deadCellDark: '#1c0a00',
    centerCellDark: '#2d1500',
    description: 'Warm sunset orange theme',
  },
];

/** The `id` of the palette used when none has been chosen. */
export const DEFAULT_PALETTE_ID = 'classic';

/**
 * Returns the palette with an `id`, or the first palette in
 * {@link COLOR_PALETTES} if none matches.
 */
export function getPaletteById(id: string): ColorPalette {
  return COLOR_PALETTES.find((p) => p.id === id) || COLOR_PALETTES[0];
}
