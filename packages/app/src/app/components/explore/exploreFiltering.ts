import type { TFunction } from 'i18next';
import { getPatternAuthorKey, getPatternHash, getPatternRulesetId } from './exploreCatalog';
import type {
  ExplorePattern,
  GroupMode,
  MetricsByHash,
  SortDirection,
  SortField,
  ExploreQueryValues,
} from './exploreTypes';
import type { ExploreLabels } from './useExploreLabels';

/** The Explore filters that have facets with option counts. */
export type FacetKey = 'category' | 'author' | 'ruleset' | 'tag';
/** The Explore query values that decide which patterns are shown. */
export type ExploreFilters = Pick<
  ExploreQueryValues,
  | 'searchQuery'
  | 'selectedCategories'
  | 'selectedSource'
  | 'selectedAuthors'
  | 'selectedRulesets'
  | 'selectedTags'
  | 'favoritesOnly'
>;
/** What {@link patternMatchesFilters} needs to filter Explore patterns. */
export interface FilterContext {
  /** The active filters. */
  filters: ExploreFilters;
  /** The grid hashes of the current user's favorite patterns. */
  favoriteHashes: Set<string>;
  /** The labels used for tag, ruleset and author matching and search. */
  labels: ExploreLabels;
  /** The translation function, used for searchable source and visibility. */
  t: TFunction;
}

/**
 * Returns whether a pattern matches the Explore filters and search query.
 *
 * The search query matches, case-insensitively, the pattern's name, category,
 * ruleset label, source and visibility labels and tags.
 *
 * @param pattern - The pattern to check.
 * @param context - The filters and the data they need.
 * @param excludedFacet - A facet to ignore, used to count that facet's
 * options. Defaults to checking every facet.
 */
export function patternMatchesFilters(
  pattern: ExplorePattern,
  context: FilterContext,
  excludedFacet?: FacetKey,
): boolean {
  const { filters, favoriteHashes, labels, t } = context;
  const {
    selectedCategories,
    selectedSource,
    selectedAuthors,
    selectedRulesets,
    selectedTags,
    favoritesOnly,
    searchQuery,
  } = filters;
  if (
    excludedFacet !== 'category' &&
    selectedCategories.size > 0 &&
    !selectedCategories.has(pattern.category)
  )
    return false;
  if (selectedSource !== 'all' && pattern.source !== selectedSource) return false;
  if (
    excludedFacet !== 'author' &&
    selectedAuthors.size > 0 &&
    !selectedAuthors.has(getPatternAuthorKey(pattern))
  )
    return false;
  if (
    excludedFacet !== 'ruleset' &&
    selectedRulesets.size > 0 &&
    !selectedRulesets.has(getPatternRulesetId(pattern))
  )
    return false;
  if (
    excludedFacet !== 'tag' &&
    selectedTags.size > 0 &&
    !labels.getPatternTags(pattern).some((tag) => selectedTags.has(tag))
  )
    return false;
  if (favoritesOnly && !favoriteHashes.has(getPatternHash(pattern.grid))) return false;

  const normalizedQuery = searchQuery.trim().toLowerCase();
  if (!normalizedQuery) return true;
  const searchableValues = [
    pattern.name,
    pattern.category,
    labels.getRulesetLabel(getPatternRulesetId(pattern)),
    pattern.source === 'system' ? t('patternSource.system') : t('patternSource.user'),
    pattern.visibility === 'private'
      ? t('playground.visibilityPrivate')
      : t('playground.visibilityPublic'),
    ...(pattern.tags ?? []),
  ];
  return searchableValues.some((value) => value.toLowerCase().includes(normalizedQuery));
}

/**
 * Returns a sorted copy of the patterns, breaking ties by name (A to Z).
 *
 * @param filtered - The patterns to sort. Not mutated.
 * @param patternMetrics - The favorite and fork counts, keyed by grid hash.
 * Missing patterns count as `0`.
 * @param sortField - The field to sort by. `user` sorts by creator name, with
 * built-in patterns under the translated system label.
 * @param sortDirection - The sort direction.
 * @param t - The translation function.
 * @param locale - The language to order text by. When omitted, the runtime's default.
 */
export function sortExplorePatterns(
  filtered: ExplorePattern[],
  patternMetrics: MetricsByHash,
  sortField: SortField,
  sortDirection: SortDirection,
  t: TFunction,
  locale?: string,
): ExplorePattern[] {
  const collator = new Intl.Collator(locale);
  return [...filtered].sort((leftPattern, rightPattern) => {
    const leftMetrics = patternMetrics[getPatternHash(leftPattern.grid)] ?? {
      favorites: 0,
      forks: 0,
    };
    const rightMetrics = patternMetrics[getPatternHash(rightPattern.grid)] ?? {
      favorites: 0,
      forks: 0,
    };
    let baseDelta: number;
    if (sortField === 'favorites') baseDelta = leftMetrics.favorites - rightMetrics.favorites;
    else if (sortField === 'forks') baseDelta = leftMetrics.forks - rightMetrics.forks;
    else if (sortField === 'name')
      baseDelta = collator.compare(leftPattern.name, rightPattern.name);
    else if (sortField === 'category')
      baseDelta = collator.compare(leftPattern.category, rightPattern.category);
    else {
      const leftUser =
        leftPattern.source === 'user' ? (leftPattern.creatorName ?? '') : t('patternSource.system');
      const rightUser =
        rightPattern.source === 'user'
          ? (rightPattern.creatorName ?? '')
          : t('patternSource.system');
      baseDelta = collator.compare(leftUser, rightUser);
    }
    if (baseDelta !== 0) return sortDirection === 'asc' ? baseDelta : -baseDelta;
    return collator.compare(leftPattern.name, rightPattern.name);
  });
}

/** A group label and the patterns in that group. */
export type PatternGroup = [string, ExplorePattern[]];

/**
 * Groups patterns by category, ruleset label or author label, in order of
 * first appearance.
 *
 * @returns The groups, a single "all patterns" group when `groupMode` is
 * `none`, or an empty array when there are no patterns.
 */
export function groupExplorePatterns(
  filteredPatterns: ExplorePattern[],
  groupMode: GroupMode,
  labels: ExploreLabels,
  t: TFunction,
): PatternGroup[] {
  if (filteredPatterns.length === 0) return [];
  if (groupMode === 'none') return [[t('explore.allPatternsGroupLabel'), filteredPatterns]];
  const grouped = new Map<string, ExplorePattern[]>();
  for (const pattern of filteredPatterns) {
    const groupLabel =
      groupMode === 'category'
        ? pattern.category
        : groupMode === 'ruleset'
          ? labels.getRulesetLabel(getPatternRulesetId(pattern))
          : labels.getAuthorLabel(getPatternAuthorKey(pattern));
    const current = grouped.get(groupLabel) ?? [];
    current.push(pattern);
    grouped.set(groupLabel, current);
  }
  return Array.from(grouped.entries());
}
