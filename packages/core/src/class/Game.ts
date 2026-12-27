import { calculateNextGeneration, calculateStats, DEFAULT_RULES } from '../core/game';
import { createLiveCell } from '../core/cells';
import { LifeGrid, GameStats, GameRules } from '../interfaces';

/**
 * A running Game of Life simulation that keeps the current grid, the rules and running statistics.
 */
class Game {
  /** The live cells of the current generation. */
  grid: LifeGrid;
  /** The number of generations advanced since the game was created. */
  generations: number;
  /** The number of live cells in the current grid. */
  totalLiveCells: number;
  /** The total number of births across all generations advanced so far. */
  totalBirths: number;
  /** The total number of deaths across all generations advanced so far. */
  totalDeaths: number;
  /** The rules used to calculate each new generation. */
  rules: GameRules;

  /**
   * Creates a game at generation `0`.
   *
   * @param grid - The initial live cells. The game keeps its own copy, so later changes on either
   * side don't affect the other.
   * @param rules - The rules to play by. Defaults to {@link DEFAULT_RULES}.
   */
  constructor(grid: LifeGrid, rules: GameRules = DEFAULT_RULES) {
    this.grid = { ...grid };
    this.generations = 0;
    this.totalLiveCells = Object.keys(this.grid).length;
    this.totalBirths = 0;
    this.totalDeaths = 0;
    this.rules = rules;
  }

  /**
   * Adds a live cell to the current grid, replacing any cell already there, and updates
   * {@link Game.totalLiveCells}.
   *
   * Replaces the grid with a new object, so a grid returned by {@link Game.getStatus} earlier is
   * left unchanged.
   *
   * @param coordinate - The cell's position as an `"x,y"` string.
   * @param color - The cell's hex color. Defaults to {@link DEFAULT_LIVE_CELL_COLOR}.
   */
  add(coordinate: string, color?: string) {
    this.grid = { ...this.grid, [coordinate]: createLiveCell(color) };
    this.totalLiveCells = Object.keys(this.grid).length;
  }

  /** Returns the number of generations advanced since the game was created. */
  getGenerations() {
    return this.generations;
  }

  /** Returns the rules the game currently plays by. */
  getRules(): GameRules {
    return this.rules;
  }

  /** Replaces the rules used for later generations. */
  setRules(rules: GameRules): void {
    this.rules = rules;
  }

  /**
   * Advances the game by one generation and updates the running statistics.
   *
   * @returns The new current grid.
   */
  next() {
    const previousGrid = this.grid;
    this.grid = calculateNextGeneration(this.grid, this.rules);

    const stats = calculateStats(previousGrid, this.grid);
    this.totalLiveCells = stats.liveCells;
    this.totalBirths += stats.births;
    this.totalDeaths += stats.deaths;

    this.generations = this.generations + 1;

    return this.grid;
  }

  /**
   * Returns the game's statistics: the current live cell count and the total births and deaths
   * so far.
   */
  getStats(): GameStats {
    return {
      liveCells: this.totalLiveCells,
      births: this.totalBirths,
      deaths: this.totalDeaths,
    };
  }

  /** Returns the live cells of the current generation. */
  getStatus() {
    return this.grid;
  }
}

export default Game;
