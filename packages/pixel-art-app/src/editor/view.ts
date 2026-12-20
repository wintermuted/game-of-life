/**
 * What is shown behind transparent pixels while editing. Like all view settings, it never
 * changes the document or its PNG export.
 *
 * - `checker`: a light or dark checkerboard, matching the theme.
 * - `none`: nothing, so the page shows through.
 * - `color`: the solid {@link ViewSettings.backgroundColor}.
 */
export type BackgroundMode = 'checker' | 'none' | 'color';

/**
 * Editor-only display settings. They change how transparent pixels and the grid are shown while
 * editing, never the document or its PNG export.
 */
export interface ViewSettings {
  /** What is shown behind transparent pixels. */
  background: BackgroundMode;
  /** The backdrop color for the `color` mode, as `#rrggbb`. Must be lowercase to be loaded. */
  backgroundColor: string;
  /** Whether to draw grid lines between pixels when zoomed in far enough. */
  gridLines: boolean;
}

/** The view settings used when none are saved or the saved ones can't be read. */
export const DEFAULT_VIEW: ViewSettings = {
  background: 'checker',
  backgroundColor: '#ffffff',
  gridLines: true,
};

/** The `localStorage` key the view settings are saved under, as JSON. */
export const VIEW_STORAGE_KEY = 'pixel-art-builder.view.v1';
const COLOR_PATTERN = /^#[0-9a-f]{6}$/;
const MODES: readonly BackgroundMode[] = ['checker', 'none', 'color'];

/**
 * Returns the size of each drawn cell and the gap between cells, in canvas pixels. Grid lines are
 * the 1px gaps between cells, shown only when `gridLines` is on and `zoom` is at least `8`.
 *
 * @param zoom - The size of one artwork pixel on screen, in canvas pixels.
 * @param gridLines - Whether grid lines are wanted. Defaults to `true`.
 */
export function getPixelLayout(zoom: number, gridLines = true): { cellSize: number; gap: number } {
  return gridLines && zoom >= 8 ? { cellSize: zoom - 1, gap: 1 } : { cellSize: zoom, gap: 0 };
}

/**
 * Returns the color shown behind a transparent pixel, or `null` to leave it see-through.
 *
 * @param view - The current view settings.
 * @param isDark - Whether the dark theme is active, which picks the checkerboard shades.
 * @param x - The pixel's column, 0-based.
 * @param y - The pixel's row, 0-based.
 */
export function backdropColor(
  view: ViewSettings,
  isDark: boolean,
  x: number,
  y: number,
): string | null {
  if (view.background === 'none') return null;
  if (view.background === 'color') return view.backgroundColor;
  const even = (x + y) % 2 === 0;
  if (isDark) return even ? '#3a3f47' : '#2a2e35';
  return even ? '#ffffff' : '#d9dde3';
}

/**
 * Reads view settings from saved JSON, replacing each missing or invalid field with its
 * {@link DEFAULT_VIEW} value. Returns {@link DEFAULT_VIEW} for `null`, empty or malformed text.
 */
export function parseViewSettings(text: string | null): ViewSettings {
  if (!text) return DEFAULT_VIEW;
  try {
    const value = JSON.parse(text) as Partial<Record<keyof ViewSettings, unknown>>;
    return {
      background: MODES.includes(value.background as BackgroundMode)
        ? (value.background as BackgroundMode)
        : DEFAULT_VIEW.background,
      backgroundColor:
        typeof value.backgroundColor === 'string' && COLOR_PATTERN.test(value.backgroundColor)
          ? value.backgroundColor
          : DEFAULT_VIEW.backgroundColor,
      gridLines: typeof value.gridLines === 'boolean' ? value.gridLines : DEFAULT_VIEW.gridLines,
    };
  } catch {
    return DEFAULT_VIEW;
  }
}

/** Returns `localStorage`, or `null` when the browser blocks access to it. */
function storage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** Returns the view settings saved in `localStorage`, or {@link DEFAULT_VIEW} if there are none. */
export function loadViewSettings(): ViewSettings {
  try {
    return parseViewSettings(storage()?.getItem(VIEW_STORAGE_KEY) ?? null);
  } catch {
    return DEFAULT_VIEW;
  }
}

/**
 * Saves view settings to `localStorage`. Best effort: a full or blocked store only means the
 * choice is not remembered.
 */
export function saveViewSettings(view: ViewSettings): void {
  try {
    storage()?.setItem(VIEW_STORAGE_KEY, JSON.stringify(view));
  } catch {
    // Ignored on purpose.
  }
}
