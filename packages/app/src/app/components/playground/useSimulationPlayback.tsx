import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { LifeGrid } from '@game-of-life/core';
import { getGenerationSpeed, updateURLWithGrid } from '@game-of-life/util';
import { useTranslation } from 'react-i18next';
import { analyzeGenerationInteractions } from './generationInteractions';
import { updateCatalogPatternInURL } from './playgroundRoute';
import { clampGenerationSpeed } from './playgroundKeyboard';
import type * as React from 'react';
import type { PlaygroundBoardState } from './usePlaygroundBoard';
import type { PlaygroundMetadata } from './usePlaygroundMetadata';
import type { BoardNotifications } from './useBoardNotifications';
/** Simulation run state and controls from {@link useSimulationPlayback}. */
export interface SimulationPlayback {
  /** Whether the simulation is running. */
  isGameRunning: boolean;
  /** Hides the stability or game-over overlay and lets it show again. */
  resetBoardStateOverlayState: () => void;
  /**
   * Called after an edit, with the grids before and after, to hide the
   * overlay. Adding cells lets a suppressed overlay show again.
   */
  handleBoardExpansion: (previousGrid: LifeGrid, nextGrid: LifeGrid) => void;
  /** The speed level, from `1` (slowest) to `10`. Starts at `5`. */
  generationSpeed: number;
  /** Runs or pauses the simulation. Shows a hint instead in edit mode. */
  toggleGame: () => void;
  /** Sets the speed level, limited to `1`–`10`, and applies it at once. */
  updateGenerationSpeed: (value: number) => void;
  /**
   * Stops the simulation. Unless `updateUrl` is `false`, writes the grid to
   * the URL.
   */
  stopGame: (updateUrl?: boolean) => void;
  /** Whether the simulation stops and shows an overlay when it stabilizes. */
  isStabilityOverlayEnabled: boolean;
  /** Called when the user turns the stability overlay on or off. */
  handleStabilityOverlayToggle: (enabled: boolean) => void;
  /**
   * The overlay showing over the board: `stability` when the live cell count
   * hasn't changed for 20 generations, `gameOver` when no cells are left, or
   * `null`.
   */
  boardStateOverlay: 'stability' | 'gameOver' | null;
  /** Dismisses the overlay, turns off stability detection and resumes. */
  continuePlayingFromBoardState: () => void;
  /** Advances the simulation by one generation. */
  nextGeneration: (_e: React.MouseEvent<HTMLButtonElement, MouseEvent>) => void;
}

/**
 * Returns the state and controls for running the simulation on a timer, and
 * stops it when the board empties or stabilizes.
 */
export function useSimulationPlayback(input: {
  board: Pick<
    PlaygroundBoardState,
    | 'boardNeedsInitialization'
    | 'generation'
    | 'isEditMode'
    | 'stats'
    | 'rules'
    | 'game'
    | 'getGame'
    | 'recordGeneration'
  >;
  metadata: Pick<PlaygroundMetadata, 'currentPatternMetadata' | 'isSystemPattern'>;
  notifications: Pick<BoardNotifications, 'notify'>;
}): SimulationPlayback {
  const {
    boardNeedsInitialization,
    generation,
    isEditMode,
    stats,
    rules,
    game,
    getGame,
    recordGeneration,
  } = input.board;
  const { currentPatternMetadata, isSystemPattern } = input.metadata;
  const { notify } = input.notifications;
  const { t } = useTranslation();
  const intervalRef = useRef<ReturnType<typeof window.setInterval> | undefined>(undefined);
  const STABILITY_GENERATION_THRESHOLD = 20;
  useEffect(() => () => window.clearInterval(intervalRef.current), []);
  const [generationSpeed, setGenerationSpeed] = useState(5);

  const [isGameRunning, setIsGameRunning] = useState(false);

  const [isStabilityOverlayEnabled, setIsStabilityOverlayEnabled] = useState(true);

  const suppressBoardStateOverlayRef = useRef(false);

  const liveCellStabilityTracker = useRef<{ lastLiveCells: number | null; streak: number }>({
    lastLiveCells: null,
    streak: 0,
  });

  const [boardStateOverlay, setBoardStateOverlay] = useState<'stability' | 'gameOver' | null>(null);

  useEffect(() => {
    if (boardNeedsInitialization) {
      liveCellStabilityTracker.current = { lastLiveCells: null, streak: 0 };
      setBoardStateOverlay(null);
    }
  }, [boardNeedsInitialization]);

  const stopGameFromEffect = useEffectEvent(() => {
    stopGame(true);
  });

  useEffect(() => {
    if (!isGameRunning || isEditMode) {
      return;
    }

    if (generation <= 0) {
      liveCellStabilityTracker.current = {
        lastLiveCells: stats.liveCells,
        streak: stats.liveCells > 0 ? 1 : 0,
      };
      return;
    }

    const tracker = liveCellStabilityTracker.current;
    if (tracker.lastLiveCells === stats.liveCells) {
      tracker.streak += 1;
    } else {
      tracker.streak = stats.liveCells > 0 ? 1 : 0;
    }
    tracker.lastLiveCells = stats.liveCells;

    if (stats.liveCells === 0) {
      if (isGameRunning) {
        stopGameFromEffect();
      }
      if (boardStateOverlay !== 'gameOver') {
        setBoardStateOverlay('gameOver');
      }
      return;
    }

    if (tracker.streak >= STABILITY_GENERATION_THRESHOLD && isStabilityOverlayEnabled) {
      if (isGameRunning) {
        stopGameFromEffect();
      }
      if (boardStateOverlay !== 'stability') {
        setBoardStateOverlay('stability');
      }
    }
  }, [
    generation,
    stats.liveCells,
    isGameRunning,
    isEditMode,
    boardStateOverlay,
    isStabilityOverlayEnabled,
  ]);

  function runGameInterval(speed = generationSpeed): void {
    intervalRef.current = window.setInterval(() => {
      const currentGame = getGame();
      const previousGrid = { ...currentGame.getStatus() };
      const nextGrid = currentGame.next();
      const generationInteractions = analyzeGenerationInteractions(previousGrid, nextGrid, rules);
      recordGeneration(generationInteractions);
    }, getGenerationSpeed(speed));
  }

  function stopGame(updateUrl = true): void {
    window.clearInterval(intervalRef.current);
    setIsGameRunning(false);

    if (updateUrl) {
      const currentGrid = game.getStatus();
      updateURLWithGrid(currentGrid);
      updateCatalogPatternInURL(isSystemPattern ? (currentPatternMetadata?.name ?? null) : null);
    }
  }

  function resetBoardStateOverlayState(): void {
    suppressBoardStateOverlayRef.current = false;
    setBoardStateOverlay(null);
  }

  function continuePlayingFromBoardState(): void {
    setIsStabilityOverlayEnabled(false);
    suppressBoardStateOverlayRef.current = true;
    setBoardStateOverlay(null);
    liveCellStabilityTracker.current = { lastLiveCells: stats.liveCells, streak: 0 };

    if (!isGameRunning) {
      runGameInterval();
      setIsGameRunning(true);
      notify(t('messages.simulationStarted'));
    }
  }

  function toggleGame(): void {
    if (isEditMode) {
      notify(t('messages.enterPlayModeToRun'));
      return;
    }

    if (isGameRunning) {
      console.info('Pausing game.');
      stopGame(true);
      notify(t('messages.simulationPaused'));
    } else {
      console.info('Starting game.');
      runGameInterval();
      setIsGameRunning(true);
      notify(t('messages.simulationStarted'));
    }
  }

  function nextGeneration(_e: React.MouseEvent<HTMLButtonElement, MouseEvent>): void {
    console.info('Next generation pushed');
    const previousGrid = { ...game.getStatus() };
    const nextGrid = game.next();
    const generationInteractions = analyzeGenerationInteractions(previousGrid, nextGrid, rules);
    recordGeneration(generationInteractions);
  }

  function updateGenerationSpeed(value: number): void {
    const nextSpeed = clampGenerationSpeed(value);
    console.info('Generation Speed updated', nextSpeed);

    setGenerationSpeed(nextSpeed);

    if (isGameRunning) {
      window.clearInterval(intervalRef.current);
      runGameInterval(nextSpeed);
    }
  }

  // Both passes intentionally advance one tracker, preserving Home's effective pause threshold.
  useEffect(() => {
    if (!isGameRunning || isEditMode) {
      return;
    }

    if (generation <= 0) {
      liveCellStabilityTracker.current = {
        lastLiveCells: stats.liveCells,
        streak: stats.liveCells > 0 ? 1 : 0,
      };
      return;
    }

    const tracker = liveCellStabilityTracker.current;
    if (tracker.lastLiveCells === stats.liveCells) {
      tracker.streak += 1;
    } else {
      tracker.streak = stats.liveCells > 0 ? 1 : 0;
    }
    tracker.lastLiveCells = stats.liveCells;

    if (stats.liveCells === 0) {
      if (isGameRunning) {
        stopGameFromEffect();
      }
      if (!suppressBoardStateOverlayRef.current && boardStateOverlay !== 'gameOver') {
        setBoardStateOverlay('gameOver');
      }
      return;
    }

    if (tracker.streak >= STABILITY_GENERATION_THRESHOLD && isStabilityOverlayEnabled) {
      if (isGameRunning) {
        stopGameFromEffect();
      }
      if (!suppressBoardStateOverlayRef.current && boardStateOverlay === null) {
        setBoardStateOverlay('stability');
      }
    }
  }, [
    generation,
    stats.liveCells,
    isGameRunning,
    isEditMode,
    boardStateOverlay,
    isStabilityOverlayEnabled,
  ]);

  function handleStabilityOverlayToggle(enabled: boolean): void {
    setIsStabilityOverlayEnabled(enabled);

    if (!enabled) {
      setBoardStateOverlay(null);
      return;
    }

    suppressBoardStateOverlayRef.current = false;
  }
  function handleBoardExpansion(previousGrid: LifeGrid, nextGrid: LifeGrid): void {
    if (Object.keys(nextGrid).length > Object.keys(previousGrid).length) {
      suppressBoardStateOverlayRef.current = false;
    }
    if (!suppressBoardStateOverlayRef.current) setBoardStateOverlay(null);
  }

  return {
    isGameRunning,
    resetBoardStateOverlayState,
    handleBoardExpansion,
    generationSpeed,
    toggleGame,
    updateGenerationSpeed,
    stopGame,
    isStabilityOverlayEnabled,
    handleStabilityOverlayToggle,
    boardStateOverlay,
    continuePlayingFromBoardState,
    nextGeneration,
  };
}
