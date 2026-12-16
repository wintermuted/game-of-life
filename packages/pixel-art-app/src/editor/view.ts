// Editor-only display settings. They change how transparent pixels and the grid are shown
// while editing, never the document or its PNG export.
export type BackgroundMode = 'checker' | 'none' | 'color';

export interface ViewSettings {
  background: BackgroundMode;
  backgroundColor: string;
  gridLines: boolean;
}

export const DEFAULT_VIEW: ViewSettings = {
  background: 'checker',
  backgroundColor: '#ffffff',
  gridLines: true,
};

export const VIEW_STORAGE_KEY = 'pixel-art-builder.view.v1';
const COLOR_PATTERN = /^#[0-9a-f]{6}$/;
const MODES: readonly BackgroundMode[] = ['checker', 'none', 'color'];

// Grid lines are the 1px gaps between cells, shown only when cells are large enough.
export function getPixelLayout(zoom: number, gridLines = true): { cellSize: number; gap: number } {
  return gridLines && zoom >= 8 ? { cellSize: zoom - 1, gap: 1 } : { cellSize: zoom, gap: 0 };
}

// The color shown behind a transparent pixel, or null to leave it see-through.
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

function storage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function loadViewSettings(): ViewSettings {
  try {
    return parseViewSettings(storage()?.getItem(VIEW_STORAGE_KEY) ?? null);
  } catch {
    return DEFAULT_VIEW;
  }
}

// Best effort: a full or blocked store only means the choice is not remembered.
export function saveViewSettings(view: ViewSettings): void {
  try {
    storage()?.setItem(VIEW_STORAGE_KEY, JSON.stringify(view));
  } catch {
    // Ignored on purpose.
  }
}
