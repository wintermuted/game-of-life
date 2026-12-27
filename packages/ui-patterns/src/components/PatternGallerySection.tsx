import type { ReactElement, ReactNode } from 'react';

/** Props for {@link PatternGallerySection}. */
export interface PatternGallerySectionProps {
  /** The section heading. Put a name in it, such as an author's, in a `<bdi translate="no">`. */
  title: ReactNode;
  /** The number of patterns, shown as a badge next to the heading. */
  count: number;
  /** An icon shown before the heading. No icon when omitted. */
  icon?: ReactNode;
  /** The section element's id, such as for in-page links. */
  id?: string;
  /** How the patterns are laid out. `'cards'` adds the card grid styling. */
  viewMode?: 'cards' | 'table';
  /** The patterns, shown under the heading. */
  children: ReactNode;
}

/** Shows a titled section of patterns with a count badge. */
export function PatternGallerySection({
  title,
  count,
  icon,
  id,
  viewMode,
  children,
}: PatternGallerySectionProps): ReactElement {
  return (
    <section
      id={id}
      className={`profile-gallery-section${viewMode === 'cards' ? ' explore-gallery-section-cards' : ''}`}
    >
      <div className="profile-section-heading-row">
        <h2>
          {icon ? (
            <span className="profile-section-heading-label">
              {icon}
              <span>{title}</span>
            </span>
          ) : (
            title
          )}
        </h2>
        <span className="wm-badge wm-badge-neutral">{count}</span>
      </div>
      {children}
    </section>
  );
}
