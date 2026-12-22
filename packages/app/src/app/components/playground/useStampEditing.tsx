import { useState } from 'react';
import { LifeGrid, patterns } from '@game-of-life/core';
import {
  updateURLWithGrid,
  StampRotation,
  mergeGridAtCoordinate,
  tintGridCells,
  rotateGridAroundBoundsCenter,
  rotateStampRotationClockwise,
  rotateStampRotationCounterClockwise,
} from '@game-of-life/util';
import { useTranslation } from 'react-i18next';
import { getGridSignature } from './playgroundRoute';
import type { Dispatch, SetStateAction } from 'react';
import type { PlaygroundBoardState } from './usePlaygroundBoard';
import type { PlaygroundMetadata } from './usePlaygroundMetadata';
import type { SimulationPlayback } from './useSimulationPlayback';
import type { BoardEditing } from './useBoardEditing';
import type { BoardPresentation } from './useBoardPresentation';
import type { BoardTransitions } from './useBoardTransitions';
import type { BoardNotifications } from './useBoardNotifications';
/** Stamp tool and pattern insertion state from {@link useStampEditing}. */
export interface StampEditing {
  /** The pattern the stamp tool places, or `null` before one is picked. */
  stampPattern: LifeGrid | null;
  /** The stamp's rotation. */
  stampRotation: StampRotation;
  /** Sets {@link StampEditing.rotateStampKeyPressToken}. */
  setRotateStampKeyPressToken: Dispatch<SetStateAction<number>>;
  /** Rotates the stamp a quarter turn clockwise. */
  rotateStampPattern: () => void;
  /** Rotates the stamp a quarter turn counterclockwise. */
  rotateStampPatternCounterClockwise: () => void;
  /** A counter bumped on each rotation shortcut, to give visual feedback. */
  rotateStampKeyPressToken: number;
  /** The stamp pattern after rotation, or `null` with no stamp. */
  rotatedStampPattern: LifeGrid | null;
  /** The rotated stamp in the draw color, or `null` with no stamp. */
  tintedStampPreviewPattern: LifeGrid | null;
  /**
   * The stamp's built-in pattern name, a "custom" label for other patterns,
   * or an empty string with no stamp.
   */
  stampPatternName: string;
  /**
   * Called when the user asks to insert a pattern at a cell. Opens the insert
   * dialog, or shows a hint outside edit mode, while running, or on system
   * patterns.
   */
  handleContextCoordinateRequest: (coordinate: string) => void;
  /** Called when the user picks a stamp pattern. */
  handleStampPatternSelect: (grid: LifeGrid) => void;
  /** Called when the user stamps at a cell. Updates the URL. */
  handleStampPatternAtCoordinate: (coordinate: string) => void;
  /**
   * Called when the user loads a pattern from text. With the stamp tool in
   * edit mode it becomes the stamp; otherwise it replaces the board.
   */
  handlePatternInputLoad: (grid: LifeGrid, rulesetId?: string) => void;
  /** The cell to insert a pattern at, or `null` when the dialog is closed. */
  contextInsertCoordinate: string | null;
  /** Closes the insert pattern dialog. */
  closeInsertPatternModal: () => void;
  /**
   * Called when the user picks a pattern in the insert dialog. Adds it at the
   * chosen cell, saves the previous grid for undo and updates the URL.
   */
  handleInsertSystemPattern: (patternGrid: LifeGrid) => void;
}

/** Returns the state and handlers for stamping and inserting patterns. */
export function useStampEditing(input: {
  board: Pick<PlaygroundBoardState, 'isEditMode' | 'currentPattern' | 'game' | 'replacePattern'>;
  metadata: Pick<PlaygroundMetadata, 'isSystemPattern'>;
  playback: Pick<
    SimulationPlayback,
    'isGameRunning' | 'resetBoardStateOverlayState' | 'handleBoardExpansion'
  >;
  editing: Pick<BoardEditing, 'activeEditTool' | 'clearSelectionGrid' | 'captureUndoSnapshot'>;
  presentation: Pick<BoardPresentation, 'activeDrawColor'>;
  transitions: Pick<BoardTransitions, 'loadCustomPattern'>;
  notifications: Pick<BoardNotifications, 'notify'>;
}): StampEditing {
  const { isEditMode, currentPattern, game, replacePattern } = input.board;
  const { isSystemPattern } = input.metadata;
  const { isGameRunning, resetBoardStateOverlayState, handleBoardExpansion } = input.playback;
  const { activeEditTool, clearSelectionGrid, captureUndoSnapshot } = input.editing;
  const { activeDrawColor } = input.presentation;
  const { loadCustomPattern } = input.transitions;
  const { notify } = input.notifications;
  const { t } = useTranslation();
  const [stampPattern, setStampPattern] = useState<LifeGrid | null>(null);

  const [stampRotation, setStampRotation] = useState<StampRotation>(0);

  const [rotateStampKeyPressToken, setRotateStampKeyPressToken] = useState(0);

  const [contextInsertCoordinate, setContextInsertCoordinate] = useState<string | null>(null);

  const rotatedStampPattern = stampPattern
    ? rotateGridAroundBoundsCenter(stampPattern, stampRotation)
    : null;

  const tintedStampPreviewPattern = rotatedStampPattern
    ? tintGridCells(rotatedStampPattern, activeDrawColor)
    : null;

  const stampPatternName = stampPattern
    ? (patterns.find((pattern) => getGridSignature(pattern.grid) === getGridSignature(stampPattern))
        ?.name ?? t('patterns.custom'))
    : '';

  function handleContextCoordinateRequest(coordinate: string): void {
    if (!isEditMode) {
      notify({ key: 'messages.enterEditModeToInsertPattern' });
      return;
    }

    if (isGameRunning) {
      notify({ key: 'messages.pauseToInsertPattern' });
      return;
    }

    if (isSystemPattern) {
      notify({ key: 'playground.systemReadonlyHint' });
      return;
    }

    setContextInsertCoordinate(coordinate);
  }

  function handlePatternInputLoad(grid: LifeGrid, rulesetId?: string): void {
    if (isEditMode && activeEditTool === 'stamp') {
      setStampPattern(grid);
      notify({ key: 'messages.stampPatternSelected' });
      return;
    }

    loadCustomPattern(grid, rulesetId);
  }

  function handleStampPatternSelect(grid: LifeGrid): void {
    setStampPattern(grid);
    notify({ key: 'messages.stampPatternSelected' });
  }

  function closeInsertPatternModal(): void {
    setContextInsertCoordinate(null);
  }

  function handleInsertSystemPattern(patternGrid: LifeGrid): void {
    if (!contextInsertCoordinate) {
      closeInsertPatternModal();
      return;
    }

    const currentGrid = game.getStatus ? game.getStatus() : currentPattern;
    const nextGrid = mergeGridAtCoordinate(currentGrid, patternGrid, contextInsertCoordinate);

    captureUndoSnapshot(currentGrid);
    clearSelectionGrid();
    resetBoardStateOverlayState();
    replacePattern(nextGrid);
    updateURLWithGrid(nextGrid);
    notify({ key: 'messages.systemPatternInserted' });
    closeInsertPatternModal();
  }

  function handleStampPatternAtCoordinate(coordinate: string): void {
    if (!rotatedStampPattern) {
      notify({ key: 'messages.selectStampPatternFirst' });
      return;
    }

    const currentGrid = game.getStatus ? game.getStatus() : currentPattern;
    const coloredStampPattern = tintGridCells(rotatedStampPattern, activeDrawColor);
    const nextGrid = mergeGridAtCoordinate(currentGrid, coloredStampPattern, coordinate);

    handleBoardExpansion(currentGrid, nextGrid);

    clearSelectionGrid();
    replacePattern(nextGrid);
    updateURLWithGrid(nextGrid);
    notify({ key: 'messages.stampPatternApplied' });
  }

  function rotateStampPattern(): void {
    setStampRotation((previous) => rotateStampRotationClockwise(previous));
  }

  function rotateStampPatternCounterClockwise(): void {
    setStampRotation((previous) => rotateStampRotationCounterClockwise(previous));
  }
  return {
    stampPattern,
    stampRotation,
    setRotateStampKeyPressToken,
    rotateStampPattern,
    rotateStampPatternCounterClockwise,
    rotateStampKeyPressToken,
    rotatedStampPattern,
    tintedStampPreviewPattern,
    stampPatternName,
    handleContextCoordinateRequest,
    handleStampPatternSelect,
    handleStampPatternAtCoordinate,
    handlePatternInputLoad,
    contextInsertCoordinate,
    closeInsertPatternModal,
    handleInsertSystemPattern,
  };
}
