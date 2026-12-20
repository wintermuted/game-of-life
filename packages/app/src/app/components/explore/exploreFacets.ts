import { getPatternAuthorKey, getPatternRulesetId } from './exploreCatalog';
import { patternMatchesFilters, type FacetKey, type FilterContext } from './exploreFiltering';
import type { ExplorePattern } from './exploreTypes';

/** The options of one Explore filter facet and how many patterns match each. */
export interface ExploreFacet {
  /**
   * The number of matching patterns for each option, plus `all` for the total,
   * ignoring this facet's own selection.
   */
  counts: Record<string, number>;
  /** The option values, most patterns first, then by label. */
  options: string[];
  /** The options with no matching patterns that aren't selected. */
  disabledOptions: string[];
  /** Whether any option has matching patterns. */
  hasAvailable: boolean;
}
/** The facet for each Explore filter. */
export type ExploreFacets = Record<FacetKey, ExploreFacet>;

/**
 * Counts the patterns that match the other filters for each option of a facet.
 *
 * @returns The count for each option, plus `all` for the total.
 */
export function getFacetCounts(
  patterns: ExplorePattern[],
  context: FilterContext,
  facet: FacetKey,
): Record<string, number> {
  const base = patterns.filter((pattern) => patternMatchesFilters(pattern, context, facet));
  const counts: Record<string, number> = { all: base.length };
  for (const pattern of base) {
    const keys =
      facet === 'category'
        ? [pattern.category]
        : facet === 'author'
          ? [getPatternAuthorKey(pattern)]
          : facet === 'ruleset'
            ? [getPatternRulesetId(pattern)]
            : context.labels.getPatternTags(pattern);
    for (const key of keys) counts[key] = (counts[key] ?? 0) + 1;
  }
  return counts;
}

/**
 * Builds a facet from its option values, sorted by count (highest first) and
 * then by label.
 *
 * @param values - The option values.
 * @param counts - The number of matching patterns for each value.
 * @param selected - The selected values, which are never disabled.
 * @param getLabel - Returns the display label for a value.
 */
export function buildFacet(
  values: string[],
  counts: Record<string, number>,
  selected: Set<string>,
  getLabel: (value: string) => string,
): ExploreFacet {
  const options = [...values].sort((left, right) => {
    const countDelta = (counts[right] ?? 0) - (counts[left] ?? 0);
    return countDelta !== 0 ? countDelta : getLabel(left).localeCompare(getLabel(right));
  });
  return {
    counts,
    options,
    disabledOptions: options.filter((value) => (counts[value] ?? 0) === 0 && !selected.has(value)),
    hasAvailable: options.some((value) => (counts[value] ?? 0) > 0),
  };
}

/** Returns the category, author, ruleset and tag facets for the patterns. */
export function getExploreFacets(
  patterns: ExplorePattern[],
  context: FilterContext,
): ExploreFacets {
  const { labels, filters } = context;
  const identity = (value: string): string => value;
  const withoutAll = (values: string[]): string[] => values.filter((value) => value !== 'all');
  return {
    category: buildFacet(
      withoutAll(labels.categoryOptions),
      getFacetCounts(patterns, context, 'category'),
      filters.selectedCategories,
      identity,
    ),
    author: buildFacet(
      withoutAll(labels.authorOptions),
      getFacetCounts(patterns, context, 'author'),
      filters.selectedAuthors,
      labels.getAuthorLabel,
    ),
    ruleset: buildFacet(
      labels.rulesetOptions,
      getFacetCounts(patterns, context, 'ruleset'),
      filters.selectedRulesets,
      labels.getRulesetLabel,
    ),
    tag: buildFacet(
      withoutAll(labels.tagOptions),
      getFacetCounts(patterns, context, 'tag'),
      filters.selectedTags,
      identity,
    ),
  };
}
