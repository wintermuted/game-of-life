import { patterns } from '@game-of-life/core';
/** A pattern in the Explore catalog: a built-in or user-created pattern. */
export type ExplorePattern = (typeof patterns)[number] & {
  /** Whether the pattern is built in (`system`) or made by a user (`user`). */
  source: 'system' | 'user';
  /** The name of the user who made it. Unset for built-in patterns. */
  creatorName?: string;
  /** Who can see the pattern. Treated as public when unset. */
  visibility?: 'public' | 'private';
  /** The number of times the pattern was favorited. */
  favoriteCount: number;
  /** The number of times the pattern was forked. */
  forkCount: number;
  /** The saved board id to open in Play. Unset when there is no saved board. */
  boardId?: string;
};

/** The author key for built-in patterns. */
export const SYSTEM_AUTHOR_KEY = '__system__';
/** The author key for user patterns with no creator name. */
export const UNKNOWN_USER_AUTHOR_KEY = '__user__';
/** The ruleset id for rules that match no named ruleset. */
export const CUSTOM_RULESET_ID = 'custom';
/** The sort field used when the URL doesn't set one. */
export const DEFAULT_SORT_FIELD = 'favorites';
/** The sort direction used when the URL doesn't set one. */
export const DEFAULT_SORT_DIRECTION = 'desc';
/** The grouping used when the URL doesn't set one. */
export const DEFAULT_GROUP_MODE = 'none';
/** The results view used when the URL doesn't set one. */
export const DEFAULT_VIEW_MODE = 'cards';

export type {
  CatalogGroupMode as GroupMode,
  CatalogSortField as SortField,
  CatalogSortDirection as SortDirection,
  CatalogViewMode as ViewMode,
} from '@game-of-life/ui-patterns';
import type {
  CatalogGroupMode as GroupMode,
  CatalogSortField as SortField,
  CatalogSortDirection as SortDirection,
  CatalogViewMode as ViewMode,
} from '@game-of-life/ui-patterns';

/** The sort fields accepted in the `sort` URL parameter. */
export const VALID_SORT_FIELDS = new Set(['favorites', 'forks', 'name', 'user', 'category']);
/** The sort directions accepted in the `direction` URL parameter. */
export const VALID_SORT_DIRECTIONS = new Set(['asc', 'desc']);
/** The sources accepted in the `source` URL parameter. */
export const VALID_SOURCES = new Set(['all', 'system', 'user']);
/** The views accepted in the `view` URL parameter. */
export const VALID_VIEW_MODES = new Set(['cards', 'table']);
/** The groupings accepted in the `groupBy` URL parameter. */
export const VALID_GROUP_MODES = new Set<GroupMode>(['none', 'category', 'ruleset', 'author']);

/** Which patterns to show by origin: all, built-in or user-created. */
export type Source = 'all' | 'system' | 'user';
/** How often a pattern was favorited and forked. */
export interface PatternMetrics {
  /** The number of times the pattern was favorited. */
  favorites: number;
  /** The number of times the pattern was forked. */
  forks: number;
}
/** Pattern metrics keyed by grid hash. */
export type MetricsByHash = Record<string, PatternMetrics>;
/** The values each multi-select filter accepts from the URL. */
export interface QueryOptions {
  /** The known categories. */
  categoryOptions: string[];
  /** The known author keys. */
  authorOptions: string[];
  /** The known ruleset ids. */
  rulesetOptions: string[];
  /** The known tags. */
  tagOptions: string[];
}
/** The Explore page's filter, sort, grouping and view state. */
export interface ExploreQueryValues {
  /** The free-text search. Empty means no search. */
  searchQuery: string;
  /** The selected categories. Empty means all categories. */
  selectedCategories: Set<string>;
  /** Which patterns to show by origin. */
  selectedSource: Source;
  /** The selected author keys. Empty means all authors. */
  selectedAuthors: Set<string>;
  /** The selected ruleset ids. Empty means all rulesets. */
  selectedRulesets: Set<string>;
  /** The selected tags. Empty means all tags. */
  selectedTags: Set<string>;
  /** Whether to show only the current user's favorites. */
  favoritesOnly: boolean;
  /** Whether to show only patterns the current user forked. */
  forkedOnly: boolean;
  /** The field to sort by. */
  sortField: SortField;
  /** The sort direction. */
  sortDirection: SortDirection;
  /** How to group the results. */
  groupMode: GroupMode;
  /** Whether results show as cards or a table. */
  viewMode: ViewMode;
}
