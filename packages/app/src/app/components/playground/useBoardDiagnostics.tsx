import { getGridSignature } from './playgroundRoute';
import type { PlaygroundBoardState } from './usePlaygroundBoard';
import type { PlaygroundMetadata } from './usePlaygroundMetadata';
/** Statistics and save eligibility derived from the current board. */
export interface BoardDiagnostics {
  /**
   * Whether the board can be saved as a template: it isn't a system pattern,
   * has advanced past generation 0 and differs from the loaded pattern.
   */
  canSaveTemplate: boolean;
  /** The live cells as pretty-printed JSON. */
  gridJSON: string;
  /** The live cells as `[coordinate, value]` pairs. */
  cellDataEntries: [string, string][];
  /** Live cell counts by lowercase color, highest first. */
  liveColorLeaderboard: { color: string; count: number }[];
  /** The highest live color count, or `0` when the board is empty. */
  maxLiveColorCount: number;
  /** Total overcrowding deaths by pressure color, highest first. */
  overcrowdingPressureLeaderboard: { color: string; count: number }[];
  /** The highest overcrowding death count, or `0` if there are none. */
  maxOvercrowdingPressureCount: number;
  /**
   * Species competition births in the last generation by color, highest
   * first, with how many of them were tie-break births.
   */
  experimentalBirthLeaderboard: { color: string; count: number; tieBreakCount: number }[];
  /** The highest species competition birth count, or `0` if there are none. */
  maxExperimentalBirthCount: number;
  /** Whether any species competition birth rule is on. */
  hasExperimentalRulesEnabled: boolean;
}

/** Returns statistics and save eligibility for the current board. */
export function useBoardDiagnostics(input: {
  board: Pick<
    PlaygroundBoardState,
    | 'generation'
    | 'currentPattern'
    | 'lastGenerationInteractions'
    | 'overcrowdingDeathLedgerByPressureColor'
    | 'rules'
    | 'game'
  >;
  metadata: Pick<PlaygroundMetadata, 'isSystemPattern'>;
}): BoardDiagnostics {
  const {
    generation,
    currentPattern,
    lastGenerationInteractions,
    overcrowdingDeathLedgerByPressureColor,
    rules,
    game,
  } = input.board;
  const { isSystemPattern } = input.metadata;
  const gameStatus = game.getStatus ? game.getStatus() : {};

  const boardModified = getGridSignature(gameStatus) !== getGridSignature(currentPattern);

  const canSaveTemplate = !isSystemPattern && generation > 0 && boardModified;

  const gridJSON = JSON.stringify(gameStatus, null, 2);

  const cellDataEntries = Object.entries(gameStatus);

  const liveColorCounts = Object.values(gameStatus).reduce<Record<string, number>>(
    (accumulator, cellColor) => {
      if (typeof cellColor !== 'string') return accumulator;
      const normalized = cellColor.toLowerCase();
      accumulator[normalized] = (accumulator[normalized] || 0) + 1;
      return accumulator;
    },
    {},
  );

  const liveColorLeaderboard = Object.entries(liveColorCounts)
    .map(([color, count]) => ({ color, count }))
    .sort((left, right) => right.count - left.count);

  const maxLiveColorCount = liveColorLeaderboard[0]?.count || 0;

  const overcrowdingPressureLeaderboard = Object.entries(overcrowdingDeathLedgerByPressureColor)
    .map(([color, count]) => ({ color, count }))
    .sort((left, right) => right.count - left.count);

  const maxOvercrowdingPressureCount = overcrowdingPressureLeaderboard[0]?.count || 0;

  const experimentalBirthLeaderboard = Object.entries(
    lastGenerationInteractions.experimentalBirthsByColor,
  )
    .map(([color, count]) => ({
      color,
      count,
      tieBreakCount: lastGenerationInteractions.tieBreakBirthsByColor[color] ?? 0,
    }))
    .sort((left, right) => right.count - left.count);

  const maxExperimentalBirthCount = experimentalBirthLeaderboard[0]?.count || 0;

  const hasExperimentalRulesEnabled =
    rules.experimentalSpeciesCompetitionBirth.enabled ||
    rules.experimentalSpeciesCompetitionDominantBirth.enabled ||
    rules.experimentalSpeciesCompetitionTieBreakBirth.enabled;
  return {
    canSaveTemplate,
    gridJSON,
    cellDataEntries,
    liveColorLeaderboard,
    maxLiveColorCount,
    overcrowdingPressureLeaderboard,
    maxOvercrowdingPressureCount,
    experimentalBirthLeaderboard,
    maxExperimentalBirthCount,
    hasExperimentalRulesEnabled,
  };
}
