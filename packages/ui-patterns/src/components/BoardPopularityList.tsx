import type { ReactElement } from 'react';
import type { LifeGrid } from '@game-of-life/core';
import { DEFAULT_PALETTE_ID, getPaletteById, type ColorPalette } from '@game-of-life/ui';
import { useTranslation } from 'react-i18next';
import PatternPreview from './PatternPreview';
import { PatternLink, type PatternLinkRenderer } from './PatternLink';

/** A fork of a board, as listed in {@link BoardPopularityList}. */
export interface BoardForkItem {
  /** The fork's id, passed to `onOpenFork`. */
  id: string;
  /** The fork's name. */
  name: string;
  /** The name of the user who made the fork. */
  author: string;
  /** The fork's cells, shown as a preview. */
  grid: LifeGrid;
  /** The URL that opens the fork. */
  href: string;
  /** When the fork was made, formatted for display. */
  forkedAt: string;
  /** When the fork was last changed, formatted for display. */
  updatedAt: string;
  /** The number of stars the fork has. */
  stars: number;
}

/** Props for {@link BoardPopularityList}. */
export interface BoardPopularityListProps {
  /**
   * Which list to show.
   *
   * - `stars`: the users who starred the board.
   * - `forks`: the board's forks.
   */
  mode: 'stars' | 'forks';
  /** The names of the users who starred the board. */
  starredByUsers: readonly string[];
  /** The board's forks. */
  forks: readonly BoardForkItem[];
  /** The palette for fork previews. Defaults to the default palette. */
  palette?: ColorPalette;
  /** Called when the user opens a fork, with its id. */
  onOpenFork?: (id: string) => void;
  /** Renders each fork's link. Defaults to {@link PatternLink}. */
  renderLink?: PatternLinkRenderer;
}

/**
 * Shows who starred a board or the board's forks, or a message when there
 * are none.
 */
export function BoardPopularityList({
  mode,
  starredByUsers,
  forks,
  palette = getPaletteById(DEFAULT_PALETTE_ID),
  onOpenFork,
  renderLink = PatternLink,
}: BoardPopularityListProps): ReactElement {
  // DEDUPLICATE-LATER: PlaygroundPatternInfo keeps its compact fork-list presentation.
  const { t } = useTranslation();
  if (mode === 'stars') {
    return starredByUsers.length === 0 ? (
      <p>{t('playground.noStarsYet')}</p>
    ) : (
      <ul className="play-popularity-list">
        {starredByUsers.map((name, index) => (
          <li key={`${name}-${index}`}>
            <bdi translate="no">{name}</bdi>
          </li>
        ))}
      </ul>
    );
  }
  if (forks.length === 0) return <p>{t('playground.noForksYet')}</p>;
  return (
    <>
      <div className="play-forks-list-head" aria-hidden="true">
        <span>{t('explore.tablePattern')}</span>
        <span>{t('playground.forkedDateLabel')}</span>
        <span>{t('playground.lastModifiedDateLabel')}</span>
        <span>{t('explore.tableStars')}</span>
      </div>
      <ul className="wm-list play-forks-list">
        {forks.map((entry) => (
          <li key={entry.id}>
            {renderLink({
              className: 'play-forks-list-link',
              href: entry.href,
              onClick: () => onOpenFork?.(entry.id),
              children: (
                <div className="play-forks-list-row">
                  <div className="play-forks-list-pattern-cell">
                    <PatternPreview grid={entry.grid} size={52} palette={palette} />
                    <div className="play-forks-list-pattern-copy">
                      <span className="play-forks-list-pattern-name">
                        <bdi translate="no">{entry.name}</bdi>
                      </span>
                      <span className="play-forks-list-pattern-meta">
                        <bdi translate="no">{entry.author}</bdi>
                      </span>
                    </div>
                  </div>
                  <span>{entry.forkedAt}</span>
                  <span>{entry.updatedAt}</span>
                  <span>{entry.stars}</span>
                </div>
              ),
            })}
          </li>
        ))}
      </ul>
    </>
  );
}
