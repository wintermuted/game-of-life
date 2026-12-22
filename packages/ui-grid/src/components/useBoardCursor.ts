import { useEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import type { LifeGrid } from '@game-of-life/core';
import type { HoveredCell } from './useCanvasDrawing';
import {
  BoardViewport,
  clampToCanvas,
  getStartCoordinate,
  isOnCanvas,
  parseCoordinateKey,
  toCanvasCell,
} from './boardGeometry';

/** How far an arrow key moves the cursor with Shift held, in cells. */
const LARGE_STEP = 10;

/** How long after a menu key a `contextmenu` event counts as the same request, in ms. */
const MENU_KEY_WINDOW = 1000;

/** The board offset each arrow key moves the cursor by, before scaling. */
const ARROW_MOVES: Record<string, [number, number]> = {
  ArrowUp: [0, 1],
  ArrowDown: [0, -1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
};

/** Returns how far to pan so a canvas index lands between `0` and `lastIndex`. */
function getPanDelta(index: number, lastIndex: number): number {
  if (index < 0) return index;

  return Math.max(0, index - lastIndex);
}

/** The cell a screen reader hears after the cursor moves or changes the board. */
export interface CursorAnnouncement {
  /** The cell, as an `"x,y"` key. */
  coordinate: string;
  /** Whether the cell was live when announced. */
  isAlive: boolean;
}

/** Inputs for {@link useBoardCursor}. */
interface Options {
  /** The live cells, keyed by `"x,y"` board coordinates. */
  grid: LifeGrid;
  /** The part of the board the canvas shows. Keep it stable between renders, as with `useMemo`. */
  viewport: BoardViewport;
  /** The cell under the pointer, where the cursor starts after a click. */
  pointerCoordinate: string | null;
  /** Whether the user can paint, select and stamp. */
  isEditMode: boolean;
  /** The tool Enter uses on the cursor cell. */
  activeEditTool: 'pencil' | 'eraser' | 'selection' | 'grab' | 'stamp';
  /** The color the pencil paints. */
  activeDrawColor: string;
  /** The pattern the stamp tool places, or `null` before one is picked. */
  stampPattern: LifeGrid | null;
  /** Called with a cell and its new color, or `null` to clear it. */
  onCellPaint?: (coordinate: string, nextCellColor: string | null) => void;
  /** Called before Enter paints or stamps. */
  onPaintStart?: () => void;
  /** Called when Enter stamps the pattern on a cell. */
  onStampPatternAtCoordinate?: (coordinate: string) => void;
  /** Called when the menu key asks to insert a pattern at a cell. */
  onContextCoordinateRequest?: (coordinate: string) => void;
  /** Called when Enter starts a selection on a cell. */
  onSelectionStart?: (coordinate: string) => void;
  /** Called when the cursor moves during a selection. */
  onSelectionChange?: (coordinate: string) => void;
  /**
   * Called when Enter or Escape ends a keyboard selection, or when the board loses focus, edit
   * mode ends or the tool changes during one.
   */
  onSelectionEnd?: () => void;
  /** Called to pan the view by whole cells, keeping the cursor on the canvas. */
  onPanByDrag?: (deltaX: number, deltaY: number) => void;
  /** Called with the cursor cell when it moves, or `null` when the board loses focus. */
  onHoverCoordinateChange?: (coordinate: string | null) => void;
}

/** The keyboard cursor's state and the board's keyboard handlers. */
export interface BoardCursor {
  /**
   * The cell the cursor is on, or would start on when the board gets focus. When the view pans
   * away from it, the cursor moves to the nearest cell at the canvas edge.
   */
  cursorCoordinate: string;
  /** The cursor's canvas cell while it is shown and on the canvas, otherwise `null`. */
  cursorCell: HoveredCell | null;
  /** The last cell to announce, or `null` before the first move or change. */
  announcement: CursorAnnouncement | null;
  /** Called when a key is pressed while the board has focus. */
  handleKeyDown: (event: KeyboardEvent<HTMLCanvasElement>) => void;
  /** Called when the board gets focus. Shows the cursor unless a pointer press focused it. */
  handleFocus: () => void;
  /** Called when the board loses focus. Hides the cursor and ends a keyboard selection. */
  handleBlur: () => void;
  /** Called when the pointer presses the board. Hides the cursor. */
  handlePointerDown: () => void;
  /** Called when the pointer moves over the board, in client pixels. Hides the cursor. */
  handlePointerMove: (clientX: number, clientY: number) => void;
  /**
   * Called when the board gets a `contextmenu` event.
   *
   * @param timeStamp - The event's time stamp, in milliseconds.
   * @returns Whether the keyboard handled the menu, so the pointer handler should not.
   */
  handleContextMenu: (timeStamp: number) => boolean;
}

/**
 * Returns a keyboard cursor for the board. Arrow keys move it, by 10 cells with Shift, and pan
 * the view to keep it on the canvas. In edit mode, Enter uses the active tool on its cell, and
 * Shift+F10 or the menu key asks to insert a pattern there.
 */
export default function useBoardCursor(options: Options): BoardCursor {
  const { grid, viewport, pointerCoordinate, isEditMode, activeEditTool } = options;
  const [storedCoordinate, setStoredCoordinate] = useState<string | null>(null);
  const [isShown, setIsShown] = useState(false);
  const [announcement, setAnnouncement] = useState<CursorAnnouncement | null>(null);
  const isShownRef = useRef(false);
  const isPointerFocusRef = useRef(false);
  const isSelectingRef = useRef(false);
  const pendingAnnouncementRef = useRef<string | null>(null);
  const menuKeyTimeRef = useRef<number | null>(null);
  const lastPointerRef = useRef<{ x: number; y: number } | null>(null);

  const storedCell = useMemo(() => {
    const cell = storedCoordinate ? toCanvasCell(storedCoordinate, viewport) : null;

    return cell ? clampToCanvas(cell, viewport) : null;
  }, [storedCoordinate, viewport]);
  const cursorCoordinate = storedCell?.coordinate ?? getStartCoordinate(viewport);
  const cursorCell = isShown && isOnCanvas(storedCell, viewport) ? storedCell : null;
  const { onSelectionEnd } = options;

  useEffect(() => {
    if (!isSelectingRef.current || (isEditMode && activeEditTool === 'selection')) return;

    isSelectingRef.current = false;
    onSelectionEnd?.();
  }, [isEditMode, activeEditTool, onSelectionEnd]);

  useEffect(() => {
    const coordinate = pendingAnnouncementRef.current;
    if (!coordinate) return;

    pendingAnnouncementRef.current = null;
    setAnnouncement({ coordinate, isAlive: grid[coordinate] !== undefined });
  }, [grid]);

  function setShown(next: boolean): void {
    isShownRef.current = next;
    setIsShown(next);
  }

  function endSelection(): void {
    if (!isSelectingRef.current) return;

    isSelectingRef.current = false;
    options.onSelectionEnd?.();
  }

  function hide(): void {
    if (!isShownRef.current) return;

    setShown(false);
    endSelection();
  }

  function getActiveCoordinate(): string {
    if (!isShownRef.current && pointerCoordinate) return pointerCoordinate;

    return cursorCoordinate;
  }

  function placeCursor(coordinate: string): void {
    setStoredCoordinate(coordinate);
    setShown(true);
    options.onHoverCoordinateChange?.(coordinate);
  }

  function keepOnCanvas(coordinate: string): void {
    const cell = toCanvasCell(coordinate, viewport);
    if (!cell) return;

    const deltaX = getPanDelta(cell.canvasRowIndex, viewport.columns - 1);
    const deltaY = getPanDelta(cell.canvasColumnIndex, viewport.rows - 1);

    if (deltaX !== 0 || deltaY !== 0) {
      options.onPanByDrag?.(deltaX, deltaY);
    }
  }

  function moveCursor(stepX: number, stepY: number): void {
    const parsed = parseCoordinateKey(getActiveCoordinate());
    if (!parsed) return;

    const next = `${parsed.x + stepX},${parsed.y + stepY}`;
    placeCursor(next);
    keepOnCanvas(next);
    if (isSelectingRef.current) options.onSelectionChange?.(next);
    setAnnouncement({ coordinate: next, isAlive: grid[next] !== undefined });
  }

  function applyActiveTool(): void {
    const coordinate = getActiveCoordinate();
    placeCursor(coordinate);
    if (!isEditMode) return;

    if (activeEditTool === 'pencil' || activeEditTool === 'eraser') {
      if (!options.onCellPaint) return;

      const isAlive = grid[coordinate] !== undefined;
      const color = activeEditTool === 'eraser' || isAlive ? null : options.activeDrawColor;
      options.onPaintStart?.();
      pendingAnnouncementRef.current = coordinate;
      options.onCellPaint(coordinate, color);
      return;
    }

    if (activeEditTool === 'stamp') {
      if (options.stampPattern) options.onPaintStart?.();
      pendingAnnouncementRef.current = coordinate;
      options.onStampPatternAtCoordinate?.(coordinate);
      return;
    }

    if (activeEditTool === 'selection') {
      if (isSelectingRef.current) {
        endSelection();
        return;
      }

      isSelectingRef.current = true;
      options.onSelectionStart?.(coordinate);
    }
  }

  function openInsertMenu(): void {
    const coordinate = getActiveCoordinate();
    placeCursor(coordinate);
    options.onContextCoordinateRequest?.(coordinate);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLCanvasElement>): void {
    if (event.altKey || event.ctrlKey || event.metaKey) return;

    pendingAnnouncementRef.current = null;
    const move = ARROW_MOVES[event.key];
    if (move) {
      event.preventDefault();
      const step = event.shiftKey ? LARGE_STEP : 1;
      moveCursor(move[0] * step, move[1] * step);
      return;
    }

    if (event.key === 'Enter') {
      event.preventDefault();
      if (!event.repeat) applyActiveTool();
      return;
    }

    if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) {
      event.preventDefault();
      menuKeyTimeRef.current = event.timeStamp;
      openInsertMenu();
      return;
    }

    if (event.key === 'Escape' && isSelectingRef.current) {
      event.preventDefault();
      endSelection();
    }
  }

  function handleFocus(): void {
    if (isPointerFocusRef.current) {
      isPointerFocusRef.current = false;
      return;
    }

    placeCursor(cursorCoordinate);
  }

  function handleBlur(): void {
    isPointerFocusRef.current = false;
    if (!isShownRef.current) return;

    hide();
    options.onHoverCoordinateChange?.(null);
  }

  function handlePointerDown(): void {
    isPointerFocusRef.current = true;
    menuKeyTimeRef.current = null;
    hide();
  }

  function handlePointerMove(clientX: number, clientY: number): void {
    const last = lastPointerRef.current;
    lastPointerRef.current = { x: clientX, y: clientY };
    if (last?.x === clientX && last.y === clientY) return;

    hide();
  }

  function handleContextMenu(timeStamp: number): boolean {
    const menuKeyTime = menuKeyTimeRef.current;
    if (menuKeyTime !== null && timeStamp - menuKeyTime < MENU_KEY_WINDOW) {
      menuKeyTimeRef.current = null;
      return true;
    }

    if (!isShownRef.current) return false;

    openInsertMenu();
    return true;
  }

  return {
    cursorCoordinate,
    cursorCell,
    announcement,
    handleKeyDown,
    handleFocus,
    handleBlur,
    handlePointerDown,
    handlePointerMove,
    handleContextMenu,
  };
}
