import { useEffect, useRef, useState } from 'react';
import { Game, LifeGrid, GameStats, GameRules } from '@game-of-life/core';
import { getGridFromURL } from '@game-of-life/util';
import { GenerationInteractionMetrics } from './playgroundTypes';
import {
  EMPTY_GENERATION_INTERACTION_METRICS,
  mergeColorCountLedger,
} from './generationInteractions';
import {
  getInitialRulesLocked,
  getEditModeFromURL,
  getRulesetFromURL,
  baseGame,
} from './playgroundRoute';
import type { Dispatch, SetStateAction } from 'react';

/** The simulation board state and actions from {@link usePlaygroundBoard}. */
export interface PlaygroundBoardState {
  /** The pattern the board starts from and resets to. */
  currentPattern: LifeGrid;
  /** The rules the simulation uses. */
  rules: GameRules;
  /**
   * Whether the game was just rebuilt from the pattern and its generation
   * count, stats and metrics are about to reset.
   */
  boardNeedsInitialization: boolean;
  /** The number of generations run since the board was last initialized. */
  generation: number;
  /** Whether the board is in edit mode rather than play mode. */
  isEditMode: boolean;
  /** Live cell, birth and death counts for the latest generation. */
  stats: GameStats;
  /**
   * The game as of this render. A handler that rebuilds the board and then
   * reads the game in the same event should use
   * {@link PlaygroundBoardState.getGame}.
   */
  game: Game;
  /** Returns the latest game instance. */
  getGame: () => Game;
  /**
   * Records a generation's interaction metrics and refreshes the generation
   * count and stats from the game.
   */
  recordGeneration: (metrics: GenerationInteractionMetrics) => void;
  /** Whether the rules are locked against changes. */
  isRulesLocked: boolean;
  /** Sets {@link PlaygroundBoardState.isRulesLocked}. */
  setIsRulesLocked: Dispatch<SetStateAction<boolean>>;
  /** Sets the rules and applies them to the running game. */
  updateRules: (rules: GameRules) => void;
  /** Replaces the pattern and rebuilds the game from it. */
  replacePattern: (grid: LifeGrid) => void;
  /** Sets {@link PlaygroundBoardState.isEditMode}. */
  setIsEditMode: Dispatch<SetStateAction<boolean>>;
  /** Rebuilds the game from the current pattern, resetting all counts. */
  reinitializeBoard: () => void;
  /** Interaction metrics from the latest generation. */
  lastGenerationInteractions: GenerationInteractionMetrics;
  /**
   * Overcrowding deaths by pressure color, totaled since the board was last
   * initialized.
   */
  overcrowdingDeathLedgerByPressureColor: Record<string, number>;
}

/**
 * Returns the playground's simulation board, initialized from the URL's
 * grid, ruleset and mode, or the R-pentomino when the URL has no grid.
 */
export function usePlaygroundBoard(): PlaygroundBoardState {
  const [boardNeedsInitialization, setBoardInitialization] = useState(true);

  const [generation, setGeneration] = useState(0);

  const [isEditMode, setIsEditMode] = useState(() => getEditModeFromURL());

  const [currentPattern, setCurrentPattern] = useState<LifeGrid>(() => {
    // Check URL for pattern on initial load
    const urlPattern = getGridFromURL();
    return urlPattern || baseGame;
  });

  const [lastGenerationInteractions, setLastGenerationInteractions] =
    useState<GenerationInteractionMetrics>(EMPTY_GENERATION_INTERACTION_METRICS);

  const [overcrowdingDeathLedgerByPressureColor, setOvercrowdingDeathLedgerByPressureColor] =
    useState<Record<string, number>>({});

  const [stats, setStats] = useState<GameStats>({ liveCells: 0, births: 0, deaths: 0 });

  const [rules, setRules] = useState<GameRules>(() => getRulesetFromURL());

  const [isRulesLocked, setIsRulesLocked] = useState(getInitialRulesLocked);

  const gameRef = useRef<Game | null>(null);
  if (!gameRef.current) gameRef.current = new Game(currentPattern, rules);
  const game = gameRef.current;

  useEffect(() => {
    if (boardNeedsInitialization) {
      console.info('Board needs Initialization');
      setBoardInitialization(false);
      setGeneration(0);
      setStats(game.getStats());
      setLastGenerationInteractions(EMPTY_GENERATION_INTERACTION_METRICS);
      setOvercrowdingDeathLedgerByPressureColor({});
    }
  }, [boardNeedsInitialization, game]);
  /** Swaps in a new game at once, so this render and its handlers already use it. */
  function rebuildGame(grid: LifeGrid): void {
    gameRef.current = new Game(grid, getGame().getRules());
    setBoardInitialization(true);
  }
  function replacePattern(grid: LifeGrid): void {
    setCurrentPattern(grid);
    rebuildGame(grid);
  }
  function getGame(): Game {
    return gameRef.current ?? game;
  }
  function reinitializeBoard(): void {
    rebuildGame(currentPattern);
  }
  function updateRules(nextRules: GameRules): void {
    setRules(nextRules);
    gameRef.current?.setRules(nextRules);
  }
  function recordGeneration(metrics: GenerationInteractionMetrics): void {
    setLastGenerationInteractions(metrics);
    setOvercrowdingDeathLedgerByPressureColor((previous) =>
      mergeColorCountLedger(previous, metrics.overcrowdingDeathsByPressureColor),
    );
    setGeneration(getGame().getGenerations());
    setStats(getGame().getStats());
  }

  return {
    currentPattern,
    rules,
    boardNeedsInitialization,
    generation,
    isEditMode,
    stats,
    game,
    getGame,
    recordGeneration,
    isRulesLocked,
    setIsRulesLocked,
    updateRules,
    replacePattern,
    setIsEditMode,
    reinitializeBoard,
    lastGenerationInteractions,
    overcrowdingDeathLedgerByPressureColor,
  };
}
