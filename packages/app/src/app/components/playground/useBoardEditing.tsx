import { useRef, useState } from 'react';
import { LifeGrid } from '@game-of-life/core';
import {
  updateURLWithGrid,
  getSelectionGrid,
  getContiguousLiveRegionByColor,
} from '@game-of-life/util';
import { useTranslation } from 'react-i18next';
import { EditTool, CenterCoordinateRequest } from './playgroundTypes';
import type { PlaygroundBoardState } from './usePlaygroundBoard';
import type { PlaygroundMetadata } from './usePlaygroundMetadata';
import type { SimulationPlayback } from './useSimulationPlayback';
import type { BoardPresentation } from './useBoardPresentation';
import type { BoardNotifications } from './useBoardNotifications';
/** Board editing state and handlers from {@link useBoardEditing}. */
export interface BoardEditing {
  /** The tool the user edits with. Starts as `pencil`. */
  activeEditTool: EditTool;
  /** Clears the current selection. */
  clearSelectionGrid: () => void;
  /** Stores a copy of a grid as the state that undo returns to. */
  captureUndoSnapshot: (grid: LifeGrid) => void;
  /** Clears the undo state and the selection. */
  resetEditingHistory: () => void;
  /** The grid that undo returns to, or `null` if there is nothing to undo. */
  undoBoardSnapshot: LifeGrid | null;
  /** The live cells inside the selection, or `null` with no selection. */
  selectedCellsGrid: LifeGrid | null;
  /** The coordinate where the selection started, or `null`. */
  selectionStartCoordinate: string | null;
  /** The coordinate where the selection ends, or `null`. */
  selectionEndCoordinate: string | null;
  /** The coordinate under the pointer, or `null` when off the board. */
  hoveredCoordinate: string | null;
  /** The latest request to center a cell, or `null` before the first. */
  centerCoordinateRequest: CenterCoordinateRequest | null;
  /** Called when the pointer moves to another cell or off the board. */
  handleHoverCoordinateChange: (coordinate: string | null) => void;
  /** Called when the user picks a tool. Other tools clear the selection. */
  handleEditToolChange: (tool: EditTool) => void;
  /** Called when the user starts dragging a selection from a cell. */
  handleSelectionStart: (coordinate: string) => void;
  /** Called when a selection drag moves to a cell. */
  handleSelectionChange: (coordinate: string) => void;
  /** Called when the user finishes dragging a selection. */
  handleSelectionEnd: () => void;
  /** Called when painting starts; saves the grid for undo. */
  handleBoardEditStart: () => void;
  /** Restores the grid saved for undo and updates the URL. */
  undoBoardChange: () => void;
  /**
   * Called when the user paints a cell, with the new color or `null` to
   * clear it. Ignored outside edit mode, while running, or on system
   * patterns. Updates the URL.
   */
  handleCellPaint: (coordinate: string, nextCellColor: string | null) => void;
  /**
   * Fills the selection or, with no selection, the same-color region under
   * the pointer with the draw color. Ignored like
   * {@link BoardEditing.handleCellPaint}.
   */
  handleSelectionColorFill: () => void;
  /** The number of live cells in a completed selection, or `0`. */
  selectionCount: number;
  /** Asks the grid to scroll a cell into the center of the view. */
  handleCenterCoordinateRequest: (coordinate: string) => void;
}

/** Returns the state and handlers for editing cells on the playground board. */
export function useBoardEditing(input: {
  board: Pick<PlaygroundBoardState, 'isEditMode' | 'currentPattern' | 'game' | 'replacePattern'>;
  metadata: Pick<PlaygroundMetadata, 'isSystemPattern'>;
  playback: Pick<
    SimulationPlayback,
    'isGameRunning' | 'resetBoardStateOverlayState' | 'handleBoardExpansion'
  >;
  presentation: Pick<BoardPresentation, 'activeDrawColor'>;
  notifications: Pick<BoardNotifications, 'notify'>;
}): BoardEditing {
  const { isEditMode, currentPattern, game, replacePattern } = input.board;
  const { isSystemPattern } = input.metadata;
  const { isGameRunning, resetBoardStateOverlayState, handleBoardExpansion } = input.playback;
  const { activeDrawColor } = input.presentation;
  const { notify } = input.notifications;
  const { t } = useTranslation();
  const [undoBoardSnapshot, setUndoBoardSnapshot] = useState<LifeGrid | null>(null);

  const [selectedCellsGrid, setSelectedCellsGrid] = useState<LifeGrid | null>(null);

  const [selectionStartCoordinate, setSelectionStartCoordinate] = useState<string | null>(null);

  const [selectionEndCoordinate, setSelectionEndCoordinate] = useState<string | null>(null);

  const selectionAnchorRef = useRef<string | null>(null);

  const [activeEditTool, setActiveEditTool] = useState<EditTool>('pencil');

  const [hoveredCoordinate, setHoveredCoordinate] = useState<string | null>(null);

  const [centerCoordinateRequest, setCenterCoordinateRequest] =
    useState<CenterCoordinateRequest | null>(null);

  function handleHoverCoordinateChange(coordinate: string | null): void {
    setHoveredCoordinate(coordinate);
  }

  function handleCenterCoordinateRequest(coordinate: string): void {
    setCenterCoordinateRequest((previous) => ({
      coordinate,
      requestKey: (previous?.requestKey ?? 0) + 1,
    }));
  }

  function handleEditToolChange(tool: EditTool): void {
    setActiveEditTool(tool);
    if (tool !== 'selection') {
      setSelectedCellsGrid(null);
      setSelectionStartCoordinate(null);
      setSelectionEndCoordinate(null);
      selectionAnchorRef.current = null;
    }
  }

  function clearSelectionGrid(): void {
    setSelectedCellsGrid(null);
    setSelectionStartCoordinate(null);
    setSelectionEndCoordinate(null);
    selectionAnchorRef.current = null;
  }

  function updateSelectionGrid(anchorCoordinate: string, focusCoordinate: string): void {
    const currentGrid = game.getStatus ? game.getStatus() : currentPattern;
    setSelectedCellsGrid(getSelectionGrid(currentGrid, anchorCoordinate, focusCoordinate));
  }

  function handleSelectionStart(coordinate: string): void {
    selectionAnchorRef.current = coordinate;
    setSelectionStartCoordinate(coordinate);
    setSelectionEndCoordinate(coordinate);
    updateSelectionGrid(coordinate, coordinate);
  }

  function handleSelectionChange(coordinate: string): void {
    if (!selectionAnchorRef.current) return;
    setSelectionEndCoordinate(coordinate);
    updateSelectionGrid(selectionAnchorRef.current, coordinate);
  }

  function handleSelectionEnd(): void {
    if (!selectionAnchorRef.current) return;

    setSelectionEndCoordinate(selectionEndCoordinate ?? selectionAnchorRef.current);
    selectionAnchorRef.current = null;
  }

  function handleBoardEditStart(): void {
    const currentGrid = game.getStatus ? game.getStatus() : currentPattern;
    setUndoBoardSnapshot({ ...currentGrid });
    clearSelectionGrid();
  }

  function undoBoardChange(): void {
    if (!undoBoardSnapshot) return;

    replacePattern(undoBoardSnapshot);
    updateURLWithGrid(undoBoardSnapshot);
    setUndoBoardSnapshot(null);
    clearSelectionGrid();
    resetBoardStateOverlayState();
    notify(t('messages.boardUndoApplied'));
  }

  function handleCellPaint(coordinate: string, nextCellColor: string | null): void {
    if (!isEditMode || isGameRunning || isSystemPattern) return;
    clearSelectionGrid();

    const currentGrid = game.getStatus();
    const newGrid = { ...currentGrid };

    if (nextCellColor) {
      newGrid[coordinate] = nextCellColor;
    } else {
      delete newGrid[coordinate];
    }

    handleBoardExpansion(currentGrid, newGrid);

    // Update the game with the new grid
    replacePattern(newGrid);

    // Update URL to allow sharing custom patterns
    updateURLWithGrid(newGrid);
  }

  function handleSelectionColorFill(): void {
    if (!isEditMode || isGameRunning || isSystemPattern) return;

    const currentGrid = game.getStatus();
    const selectedCoordinates = selectedCellsGrid ? Object.keys(selectedCellsGrid) : [];
    const fillCoordinates =
      selectedCoordinates.length > 0
        ? selectedCoordinates
        : hoveredCoordinate
          ? getContiguousLiveRegionByColor(currentGrid, hoveredCoordinate)
          : [];

    if (fillCoordinates.length === 0) {
      return;
    }

    const nextGrid = { ...currentGrid };

    for (const coordinate of fillCoordinates) {
      nextGrid[coordinate] = activeDrawColor;
    }

    setUndoBoardSnapshot({ ...currentGrid });
    handleBoardExpansion(currentGrid, nextGrid);

    replacePattern(nextGrid);
    updateURLWithGrid(nextGrid);

    if (selectedCoordinates.length > 0) {
      clearSelectionGrid();
      notify(t('messages.selectionColorFilled', { color: activeDrawColor }));
    } else {
      notify(t('messages.areaColorFilled', { color: activeDrawColor }));
    }
  }

  const selectionCount =
    selectionStartCoordinate && selectionEndCoordinate
      ? Object.keys(selectedCellsGrid ?? {}).length
      : 0;
  function captureUndoSnapshot(grid: LifeGrid): void {
    setUndoBoardSnapshot({ ...grid });
  }
  function resetEditingHistory(): void {
    setUndoBoardSnapshot(null);
    clearSelectionGrid();
  }

  return {
    activeEditTool,
    clearSelectionGrid,
    captureUndoSnapshot,
    resetEditingHistory,
    undoBoardSnapshot,
    selectedCellsGrid,
    selectionStartCoordinate,
    selectionEndCoordinate,
    hoveredCoordinate,
    centerCoordinateRequest,
    handleHoverCoordinateChange,
    handleEditToolChange,
    handleSelectionStart,
    handleSelectionChange,
    handleSelectionEnd,
    handleBoardEditStart,
    undoBoardChange,
    handleCellPaint,
    handleSelectionColorFill,
    selectionCount,
    handleCenterCoordinateRequest,
  };
}
