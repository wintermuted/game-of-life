import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import {
  groupExplorePatterns,
  patternMatchesFilters,
  sortExplorePatterns,
  type PatternGroup,
} from './exploreFiltering';
import { getExploreFacets, type ExploreFacets } from './exploreFacets';
import type { ExplorePattern, MetricsByHash, ExploreQueryValues } from './exploreTypes';
import type { ExploreLabels } from './useExploreLabels';

/** The filtered, sorted and grouped Explore results and the facet counts. */
export interface ExploreResultsState {
  /** The number of patterns that match the filters. */
  filteredCount: number;
  /** The matching patterns, sorted and grouped. */
  groupedPatterns: PatternGroup[];
  /** The options and counts for each filter facet. */
  facets: ExploreFacets;
}

/**
 * Returns the Explore patterns that match the query, sorted and grouped, and
 * the facet counts.
 *
 * @param browsablePatterns - The patterns to filter.
 * @param query - The filter, sort and grouping state.
 * @param labels - The filter options and label functions.
 * @param favoriteHashes - The grid hashes the current user has favorited.
 * @param patternMetrics - The favorite and fork counts, keyed by grid hash.
 */
export function useExploreResults(
  browsablePatterns: ExplorePattern[],
  query: ExploreQueryValues,
  labels: ExploreLabels,
  favoriteHashes: Set<string>,
  patternMetrics: MetricsByHash,
): ExploreResultsState {
  const { t, i18n } = useTranslation();
  const locale = i18n.resolvedLanguage ?? i18n.language;
  const {
    searchQuery,
    selectedCategories,
    selectedSource,
    selectedAuthors,
    selectedRulesets,
    selectedTags,
    favoritesOnly,
  } = query;
  const filters = useMemo(
    () => ({
      searchQuery,
      selectedCategories,
      selectedSource,
      selectedAuthors,
      selectedRulesets,
      selectedTags,
      favoritesOnly,
    }),
    [
      searchQuery,
      selectedCategories,
      selectedSource,
      selectedAuthors,
      selectedRulesets,
      selectedTags,
      favoritesOnly,
    ],
  );
  const context = useMemo(
    () => ({ filters, labels, favoriteHashes, t }),
    [filters, labels, favoriteHashes, t],
  );
  const filteredPatterns = useMemo(
    () =>
      sortExplorePatterns(
        browsablePatterns.filter((pattern) => patternMatchesFilters(pattern, context)),
        patternMetrics,
        query.sortField,
        query.sortDirection,
        t,
        locale,
      ),
    [browsablePatterns, context, patternMetrics, query.sortField, query.sortDirection, t, locale],
  );
  const groupedPatterns = useMemo(
    () => groupExplorePatterns(filteredPatterns, query.groupMode, labels, t),
    [filteredPatterns, query.groupMode, labels, t],
  );
  const facets = useMemo(
    () => getExploreFacets(browsablePatterns, context, locale),
    [browsablePatterns, context, locale],
  );
  return { filteredCount: filteredPatterns.length, groupedPatterns, facets };
}
