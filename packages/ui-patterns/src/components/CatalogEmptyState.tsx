import type { ReactElement, ReactNode } from 'react';
import { Search } from 'lucide-react';

/** Props for {@link CatalogEmptyState}. */
export interface CatalogEmptyStateProps {
  /** The heading. */
  title: string;
  /** The text under the heading. */
  description: string;
  /** The reset button text. */
  actionLabel: string;
  /** Called when the user clicks the reset button. */
  onReset: () => void;
  /** The icon shown above the text. Defaults to a search icon. */
  icon?: ReactNode;
}

/** Shows a message when a catalog has no results, with a button to reset. */
export function CatalogEmptyState({
  title,
  description,
  actionLabel,
  onReset,
  icon = <Search size={24} aria-hidden="true" />,
}: CatalogEmptyStateProps): ReactElement {
  return (
    <div className="explore-empty-state">
      {icon}
      <div>
        <h2>{title}</h2>
        <p>{description}</p>
      </div>
      <button className="btn btn-sm btn-secondary-neutral" type="button" onClick={onReset}>
        {actionLabel}
      </button>
    </div>
  );
}
