import type { ExplorePattern, MetricsByHash } from './exploreTypes';
import type { ExploreQueryState } from './useExploreQueryState';
import type { ExploreActions } from './useExploreActions';
import type { ExploreLabels } from './useExploreLabels';
/** Props shared by the badges shown for an Explore pattern. */
export interface BadgeProps {
  /** The pattern the badges describe. */
  pattern: ExplorePattern;
  /** Returns the pattern's tags and ruleset labels. */
  labels: Pick<ExploreLabels, 'getPatternTags' | 'getRulesetLabel'>;
  /** The filter setters a badge calls to filter by its value when clicked. */
  filters: Pick<
    ExploreQueryState,
    'setSelectedSource' | 'setSelectedCategories' | 'setSelectedRulesets' | 'setSelectedTags'
  >;
}
/** Props shared by the Explore card and table views of patterns. */
export interface PatternViewProps {
  /** The grid hashes of the current user's favorite patterns. */
  favoriteHashes: Set<string>;
  /** The favorite and fork counts, keyed by grid hash. */
  patternMetrics: MetricsByHash;
  /** Returns the pattern's tags and ruleset labels. */
  labels: BadgeProps['labels'];
  /** The filter setters badges call when clicked. */
  filters: BadgeProps['filters'];
  /** The favorite and fork handlers for each pattern. */
  actions: Pick<ExploreActions, 'handleFavorite' | 'handleFork'>;
}
