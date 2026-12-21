import { ArrowDown, ArrowDownUp, ArrowUp } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { SortableTableHeader } from '@wintermuted/ui-react';
import type { SortField, SortDirection } from './exploreTypes';

/** Props for {@link ExploreSortHeader}. */
interface SortHeaderProps {
  /** The field this column sorts by. */
  field: SortField;
  /** The column heading. */
  label: string;
  /** The field the table is sorted by. */
  sortField: SortField;
  /** The sort direction. */
  sortDirection: SortDirection;
  /** Called when the user clicks the heading, with this column's field. */
  onSort: (field: SortField) => void;
  /**
   * Called when the user clicks the direction button, with this column's
   * field.
   */
  onDirection: (field: SortField) => void;
}

/**
 * Shows a sortable Explore table column heading, with an icon for its sort
 * state, and lets the user sort by the column or change the direction.
 */
export function ExploreSortHeader({
  field,
  label,
  sortField,
  sortDirection,
  onSort,
  onDirection,
}: SortHeaderProps): React.JSX.Element {
  const { t } = useTranslation();
  const Icon = field === sortField ? (sortDirection === 'asc' ? ArrowUp : ArrowDown) : ArrowDownUp;
  return (
    <SortableTableHeader
      column={field}
      label={label}
      active={field === sortField}
      direction={sortDirection}
      onSort={onSort}
      onDirection={onDirection}
      directionLabel={t('explore.sortDirectionColumnLabel', {
        direction: t('explore.sortDirectionLabel'),
        column: label,
      })}
      directionIcon={<Icon size={12} aria-hidden="true" />}
    />
  );
}
