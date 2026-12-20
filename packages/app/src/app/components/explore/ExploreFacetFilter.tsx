import { useTranslation } from 'react-i18next';
import { FacetFilter } from '@wintermuted/ui-react';
import type { ExploreFacet } from './exploreFacets';

/** Props for {@link ExploreFacetFilter}. */
interface FacetFilterProps {
  /** The heading shown above the options. */
  label: string;
  /** The label of the option that clears the selection. */
  allLabel: string;
  /** The options and their pattern counts. */
  facet: ExploreFacet;
  /** The selected option values. Empty means no filter. */
  selected: Set<string>;
  /** Called when the user changes the selection, with the new selection. */
  setSelected: React.Dispatch<React.SetStateAction<Set<string>>>;
  /** Returns the display label for an option value. */
  getLabel: (value: string) => string;
}

/**
 * Lets the user filter Explore patterns by the options of one facet, with a
 * count beside each option.
 */
export function ExploreFacetFilter({
  label,
  allLabel,
  facet,
  selected,
  setSelected,
  getLabel,
}: FacetFilterProps): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <FacetFilter
      label={label}
      options={facet.options.map((value) => ({
        value,
        label: getLabel(value),
        count: facet.counts[value] ?? 0,
        disabled: (facet.counts[value] ?? 0) === 0 && !selected.has(value),
        hidden: facet.disabledOptions.includes(value),
      }))}
      selected={[...selected]}
      onChange={(values) => setSelected(new Set(values))}
      available={facet.hasAvailable}
      emptyLabel={t('explore.noFiltersAvailable')}
      reset={{
        label: allLabel,
        count: facet.counts.all ?? 0,
        selected: selected.size === 0,
        onSelect: () => setSelected(new Set()),
      }}
      moreLabel={t('explore.showMoreFilterOptions', { count: facet.disabledOptions.length })}
      fewerLabel={t('explore.showFewerFilterOptions')}
    />
  );
}
