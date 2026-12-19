/** Who made a pattern: the built-in catalog (`system`) or a user (`user`). */
export type PatternSource = 'system' | 'user';

/** Whether the name dialog renames the current board or names a new fork. */
export type NameModalMode = 'rename' | 'fork';

/**
 * Whether the board details dialog saves a new board (`save`) or edits the
 * details of a saved one (`edit`).
 */
export type DraftSaveModalMode = 'save' | 'edit';

/** The tool the user edits the board with. */
export type EditTool = 'pencil' | 'eraser' | 'selection' | 'grab' | 'stamp';

/**
 * The ruleset picked in the rules panel, or `custom` when the rules don't
 * match an implemented ruleset.
 */
export type RulesetSelectionId =
  | 'standard'
  | 'highlife'
  | 'day-and-night'
  | 'life-without-death'
  | 'custom';

/** A request for the grid to scroll a cell into the center of the view. */
export interface CenterCoordinateRequest {
  /** The coordinate key of the cell to center. */
  coordinate: string;
  /** A value that changes with each request, so repeat requests still apply. */
  requestKey: number;
}

/** Catalog details for a known pattern, shown in the playground. */
export interface PlayPatternMetadata {
  /** The base64-encoded grid that identifies the pattern. */
  hash: string;
  /** The pattern's display name. */
  name: string;
  /** The pattern's category. */
  category: string;
  /** Who made the pattern. */
  source: PatternSource;
  /** The user who made the pattern. Omitted for system patterns. */
  creatorName?: string;
  /** The number of users who starred the pattern. */
  favoriteCount: number;
  /** The number of forks made from the pattern. */
  forkCount: number;
  /** Tags for exploring similar patterns. Omitted when there are none. */
  tags?: string[];
  /** A description of the pattern. Omitted when there is none. */
  description?: string;
  /** A link to more information. Omitted when there is none. */
  referenceUrl?: string;
}

/** Counts of color interactions in a generation, keyed by lowercase color. */
export interface GenerationInteractionMetrics {
  /** Overcrowding deaths, by the most common foreign neighbor color. */
  overcrowdingDeathsByPressureColor: Record<string, number>;
  /** Species competition births among mixed-color neighbors, by born color. */
  experimentalBirthsByColor: Record<string, number>;
  /** Births where the most common neighbor colors were tied, by born color. */
  tieBreakBirthsByColor: Record<string, number>;
}
