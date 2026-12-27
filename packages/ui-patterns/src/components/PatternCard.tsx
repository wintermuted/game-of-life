import { GitFork, Star } from 'lucide-react';
import type { ReactElement, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { LifeGrid } from '@game-of-life/core';
import { DEFAULT_PALETTE_ID, getPaletteById } from '@game-of-life/ui';
import PatternPreview from './PatternPreview';
import { PatternLink, type PatternLinkRenderer } from './PatternLink';

/** Props for {@link PatternCard}. */
export interface PatternCardProps {
  /** The pattern name, shown as the card title. */
  name: string;
  /** The pattern's cells, shown as a preview. */
  grid: LifeGrid;
  /** The URL the preview and title link to. */
  href: string;
  /** The id of the palette for the preview. Defaults to the default palette. */
  selectedPaletteId?: string;
  /** Whether the current user has favorited the pattern. */
  favorite: boolean;
  /** The number of users who favorited the pattern. */
  favoriteCount: number;
  /** The number of forks of the pattern. */
  forkCount: number;
  /** A badge shown next to the title, such as where the pattern is from. */
  sourceBadge?: ReactNode;
  /** Content shown under the title, such as metadata badges. */
  metadata?: ReactNode;
  /** Called when the user clicks the preview or title link. */
  onOpen?: () => void;
  /** Called when the user clicks the fork button. */
  onFork: () => void;
  /** Called when the user clicks the favorite button. */
  onFavorite: () => void;
  /** Renders the preview and title links. Defaults to {@link PatternLink}. */
  renderLink?: PatternLinkRenderer;
}

// DEDUPLICATE-LATER: ProfileBoardSection retains its profile-specific card.
/**
 * Shows a pattern as a card with a preview, title, and fork and favorite
 * buttons with their counts.
 */
export function PatternCard({
  name,
  grid,
  href,
  selectedPaletteId = DEFAULT_PALETTE_ID,
  favorite,
  favoriteCount,
  forkCount,
  sourceBadge,
  metadata,
  onOpen,
  onFork,
  onFavorite,
  renderLink = PatternLink,
}: PatternCardProps): ReactElement {
  const { t } = useTranslation();
  return (
    <article className="card card-body explore-pattern-card">
      {renderLink({
        href,
        className: 'explore-card-preview-link',
        onClick: onOpen,
        'aria-hidden': true,
        tabIndex: -1,
        children: (
          <div className="profile-board-preview">
            <PatternPreview grid={grid} size={88} palette={getPaletteById(selectedPaletteId)} />
          </div>
        ),
      })}
      <div className="profile-board-meta">
        <div className="profile-board-meta-title-row">
          {renderLink({
            href,
            className: 'explore-card-title-link',
            onClick: onOpen,
            children: (
              <h3>
                <bdi translate="no">{name}</bdi>
              </h3>
            ),
          })}
          {sourceBadge}
        </div>
        {metadata}
      </div>
      <div className="explore-pattern-actions">
        <button
          className="btn btn-sm btn-secondary-neutral explore-action-btn"
          type="button"
          onClick={onFork}
        >
          <GitFork size={13} aria-hidden="true" />
          {t('explore.forkPattern')}
          <span className="explore-action-count">{forkCount}</span>
        </button>
        <button
          className="btn btn-sm btn-secondary-neutral explore-action-btn explore-favorite-btn"
          type="button"
          onClick={onFavorite}
        >
          <Star size={13} fill={favorite ? 'currentColor' : 'none'} />
          <span>{favorite ? t('explore.favorited') : t('explore.favorite')}</span>
          <span className="explore-action-count">{favoriteCount}</span>
        </button>
      </div>
    </article>
  );
}
