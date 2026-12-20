/** A live cell's color, as a six-digit hex string such as `#22c55e`. */
export type LifeCell = string;

/**
 * The live cells of a board, keyed by `"x,y"` coordinate with integer `x` and `y`.
 *
 * Cells not in the map are dead. The board has no edges, so coordinates can be negative.
 */
export interface LifeGrid {
  /** The live cell at a coordinate. */
  [coordinate: string]: LifeCell;
}

/** Statistics for a generation transition. */
export interface GameStats {
  /** The number of live cells after the transition. */
  liveCells: number;
  /** The number of cells that came alive. */
  births: number;
  /** The number of cells that died. */
  deaths: number;
}

/** A game rule that players can turn on or off. */
export interface GameRule {
  /** The rule's key in {@link GameRules}. */
  id: string;
  /** The rule's display name. */
  name: string;
  /** A sentence that explains the rule to players. */
  description: string;
  /** Whether the rule is in effect. */
  enabled: boolean;
}

/** The neighbor counts that make cells come alive or survive in a life-like ruleset. */
export interface LifeLikeRuleProfile {
  /** The live neighbor counts, from `0` to `8`, at which a dead cell comes alive. */
  birth: number[];
  /** The live neighbor counts, from `0` to `8`, at which a live cell stays alive. */
  survival: number[];
}

/** Configuration for all game rules. */
export interface GameRules {
  /** Lets live cells with two live neighbors survive. */
  survival2: GameRule;
  /** Lets live cells with three live neighbors survive. */
  survival3: GameRule;
  /** Brings dead cells with three live neighbors to life. */
  birth3: GameRule;
  /** Brings dead cells with six live neighbors to life, as in HighLife. */
  birth6: GameRule;
  /** Blocks births among neighbors of more than one color, unless dominant birth is on. */
  experimentalSpeciesCompetitionBirth: GameRule;
  /**
   * Gives a mixed-color birth the most common neighbor color, when species competition birth is
   * on.
   */
  experimentalSpeciesCompetitionDominantBirth: GameRule;
  /**
   * Picks one of the tied colors at random when dominant birth finds a tie, instead of blocking
   * the birth.
   */
  experimentalSpeciesCompetitionTieBreakBirth: GameRule;
  /**
   * Describes death by overpopulation for display only; cells die whenever they don't survive, so
   * turning it off has no effect.
   */
  death: GameRule;
  /**
   * The birth and survival counts to play by instead of `survival2`, `survival3`, `birth3` and
   * `birth6`. When omitted, those rules decide births and survival.
   */
  lifeLikeProfile?: LifeLikeRuleProfile;
}

/** The key of a toggleable rule in {@link GameRules}. */
export type GameRuleKey = Exclude<keyof GameRules, 'lifeLikeProfile'>;

/** Metadata and rules for a named cellular automaton ruleset. */
export interface GameRulesetDefinition {
  /** The ruleset's unique ID, such as `standard` or `highlife`. */
  id: string;
  /** The ruleset's display name. */
  name: string;
  /** The ruleset in birth/survival notation, such as `B3/S23`. */
  classification: string;
  /** Whether the engine can play the ruleset. */
  implemented: boolean;
  /** Extra notes about the ruleset. When omitted, there are none. */
  notes?: string;
  /** The rules the ruleset plays by. */
  rules: GameRules;
}
