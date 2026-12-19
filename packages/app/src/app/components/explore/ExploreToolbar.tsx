import { PatternCatalogToolbar } from '@game-of-life/ui-patterns';
import type { ExploreQueryState } from './useExploreQueryState';

/** Props for {@link ExploreToolbar}: the view, grouping and sort state. */
type ToolbarProps = Pick<
  ExploreQueryState,
  | 'viewMode'
  | 'setViewMode'
  | 'groupMode'
  | 'setGroupMode'
  | 'favoritesOnly'
  | 'setFavoritesOnly'
  | 'forkedOnly'
  | 'setForkedOnly'
  | 'sortField'
  | 'setSortField'
  | 'sortDirection'
  | 'setSortDirection'
>;

/**
 * Lets the user change the Explore view, grouping, sort and favorites and
 * forked toggles.
 */
export function ExploreToolbar(props: ToolbarProps): React.JSX.Element {
  return (
    <PatternCatalogToolbar
      viewMode={props.viewMode}
      onViewModeChange={props.setViewMode}
      groupMode={props.groupMode}
      onGroupModeChange={props.setGroupMode}
      favoritesOnly={props.favoritesOnly}
      onFavoritesOnlyChange={props.setFavoritesOnly}
      forkedOnly={props.forkedOnly}
      onForkedOnlyChange={props.setForkedOnly}
      sortField={props.sortField}
      onSortFieldChange={props.setSortField}
      sortDirection={props.sortDirection}
      onSortDirectionChange={props.setSortDirection}
    />
  );
}
