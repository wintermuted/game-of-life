import type { LifeGrid } from '@game-of-life/core';

/** Props for the board's play and edit controls (`GridControls`). */
export interface GridControlsProps {
  /**
   * Which controls to show. Defaults to `'edit'`.
   *
   * - `play`: the mode toggle, playback controls and, in edit mode, the edit
   *   toolbar.
   * - `edit`: the copy URL button, the hovered cell readout and the color
   *   picker.
   */
  variant?: 'play' | 'edit';
  /** Called when the user clicks the next generation button. */
  nextGeneration: (e: React.MouseEvent<HTMLButtonElement, MouseEvent>) => void;
  /** Called when the user changes the speed, with the new level (1 to 10). */
  updateGenerationSpeed: (value: number) => void;
  /** The generation speed level, from 1 (slowest) to 10 (fastest). */
  generationSpeed: number;
  /**
   * The `x,y` key of the cell under the pointer. Shows a "none" label when
   * `null` or omitted.
   */
  hoveredCoordinate?: string | null;
  /** Called when the user clicks the reset button. */
  onResetRequested: () => void;
  /** Called when the user clicks play or pause. */
  toggleGame: () => void;
  /**
   * Whether the simulation is running. Disables reset and the color picker.
   */
  isGameRunning: boolean;
  /** Called when the user clicks the copy URL button. */
  copyCurrentURL: () => void;
  /** The id of the color palette used for pattern previews. */
  selectedPaletteId: string;
  /** The hex color new cells are drawn with. */
  selectedDrawColor: string;
  /** Called when picking a system color switches palettes, with the id. */
  onPaletteChange: (paletteId: string) => void;
  /** Called when the user picks or enters a draw color, with its hex value. */
  onDrawColorChange: (color: string) => void;
  /** Called when the user commits a custom color, with its hex value. */
  onCustomColorCommitted?: (color: string) => void;
  /**
   * Whether the board is in edit mode. Shows the edit toolbar and disables
   * playback. Defaults to `false`.
   */
  isEditMode?: boolean;
  /** Called when the user switches to edit mode. */
  onEnterEditMode?: () => void;
  /** Called when the user switches to play mode. */
  onEnterPlayMode?: () => void;
  /** Called when the user clicks the undo button. */
  onUndoBoardChange?: () => void;
  /** Whether there is a board change to undo. Defaults to `false`. */
  canUndoBoardChange?: boolean;
  /**
   * Whether the board is a built-in pattern, which can't be edited. Defaults
   * to `false`.
   */
  isSystemPattern?: boolean;
  /**
   * The selected edit tool. Defaults to `'pencil'`.
   *
   * - `pencil`: draws cells.
   * - `eraser`: clears cells.
   * - `selection`: selects a rectangle of cells.
   * - `grab`: pans the board.
   * - `stamp`: places the selected stamp pattern.
   */
  activeEditTool?: 'pencil' | 'eraser' | 'selection' | 'grab' | 'stamp';
  /** Called when the user picks an edit tool. */
  onEditToolChange?: (tool: 'pencil' | 'eraser' | 'selection' | 'grab' | 'stamp') => void;
  /** The number of selected cells. Not currently shown. */
  selectionCount?: number;
  /** Called when the user fills the selection with the draw color. */
  onFillSelectionColor?: () => void;
  /**
   * The selected stamp pattern, before rotation. `null` or omitted when none
   * is selected.
   */
  stampPattern?: LifeGrid | null;
  /**
   * The selected stamp pattern as rotated, shown on the stamp button. `null`
   * or omitted shows a stamp icon.
   */
  stampPreviewPattern?: LifeGrid | null;
  /** The name of the selected stamp. Empty or omitted shows "custom". */
  stampPatternName?: string;
  /** The stamp's clockwise rotation, in degrees. Defaults to `0`. */
  stampRotation?: 0 | 90 | 180 | 270;
  /**
   * A counter bumped each time the rotate hotkey is pressed. Each new
   * positive value briefly highlights the rotate button. Defaults to `0`.
   */
  rotateStampKeyPressToken?: number;
  /** Called when the user clicks the rotate stamp button. */
  onRotateStamp?: () => void;
  /** Called when the user picks a stamp pattern, with its grid. */
  onStampPatternSelect?: (grid: LifeGrid) => void;
}
