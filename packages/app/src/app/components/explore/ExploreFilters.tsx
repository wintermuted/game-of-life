import { Search } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { isolate } from '@game-of-life/i18n';
import { ExploreFacetFilter } from './ExploreFacetFilter';
import { isAuthorKeyName } from './exploreCatalog';
import type { ExploreFacets } from './exploreFacets';
import type { ExploreLabels } from './useExploreLabels';
import type { ExploreQueryState } from './useExploreQueryState';

/** Props for {@link ExploreFilters}. */
interface ExploreFiltersProps {
  /** The search text, facet selections and their setters. */
  query: Pick<
    ExploreQueryState,
    | 'searchQuery'
    | 'setSearchQuery'
    | 'selectedCategories'
    | 'setSelectedCategories'
    | 'selectedRulesets'
    | 'setSelectedRulesets'
    | 'selectedTags'
    | 'setSelectedTags'
    | 'selectedAuthors'
    | 'setSelectedAuthors'
  >;
  /** The options and counts for each facet. */
  facets: ExploreFacets;
  /** Returns the display labels for ruleset ids and author keys. */
  labels: Pick<ExploreLabels, 'getRulesetLabel' | 'getAuthorLabel'>;
  /** The number of patterns that match the filters. */
  filteredCount: number;
  /** Called when the user clicks the clear filters button. */
  onClear: () => void;
}
/** Returns a facet value unchanged, for facets whose values are labels. */
const identity = (value: string): string => value;

/**
 * Shows the Explore sidebar, which lets the user search patterns and filter
 * them by category, ruleset, tag and author.
 */
export function ExploreFilters({
  query,
  facets,
  labels,
  filteredCount,
  onClear,
}: ExploreFiltersProps): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <aside className="explore-sidebar">
      <section className="explore-filters-card">
        <div className="explore-filters-row">
          <div className="explore-search-section">
            <div className="explore-search-input-wrap">
              <Search size={14} className="explore-search-input-icon" aria-hidden="true" />
              <input
                className="wm-input explore-search-input"
                type="search"
                value={query.searchQuery}
                onChange={(event) => query.setSearchQuery(event.target.value)}
                placeholder={t('explore.searchPlaceholder')}
                aria-label={t('explore.searchPlaceholder')}
              />
            </div>
          </div>
          <div className="explore-filters-meta-row">
            <p className="profile-persistence-note">
              {t('explore.resultsCount', { count: filteredCount })}
            </p>
            <button className="btn btn-sm btn-secondary-neutral" type="button" onClick={onClear}>
              {t('explore.clearFilters')}
            </button>
          </div>
          <ExploreFacetFilter
            label={t('explore.categoryFilterLabel')}
            allLabel={t('explore.categoryAll')}
            facet={facets.category}
            selected={query.selectedCategories}
            setSelected={query.setSelectedCategories}
            getLabel={identity}
          />
          <ExploreFacetFilter
            label={t('explore.rulesetFilterLabel')}
            allLabel={t('explore.rulesetAll')}
            facet={facets.ruleset}
            selected={query.selectedRulesets}
            setSelected={query.setSelectedRulesets}
            getLabel={labels.getRulesetLabel}
          />
          <ExploreFacetFilter
            label={t('explore.tagFilterLabel')}
            allLabel={t('explore.tagAll')}
            facet={facets.tag}
            selected={query.selectedTags}
            setSelected={query.setSelectedTags}
            getLabel={identity}
          />
          <ExploreFacetFilter
            label={t('explore.authorFilterLabel')}
            allLabel={t('explore.authorAll')}
            facet={facets.author}
            selected={query.selectedAuthors}
            setSelected={query.setSelectedAuthors}
            getLabel={(key) =>
              isAuthorKeyName(key)
                ? isolate(labels.getAuthorLabel(key))
                : labels.getAuthorLabel(key)
            }
          />
        </div>
      </section>
    </aside>
  );
}
