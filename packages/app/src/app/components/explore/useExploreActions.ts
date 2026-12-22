import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { LifeGrid } from '@game-of-life/core';
import {
  getForkOrigins,
  setSavedTemplateNames,
  toggleFavoriteBoard,
  trackRecentBoard,
  upsertSavedBoard,
  upsertForkOrigin,
  getSavedTemplateNames,
} from '@game-of-life/api';
import type { Message } from '../../../i18n/message';
import { buildPatternMetrics, getPatternHash } from './exploreCatalog';
import type { ExplorePattern } from './exploreTypes';
import type { ExploreCatalogState } from './useExploreCatalog';
/** The Explore favorite and fork actions and the toast they show. */
export interface ExploreActions {
  /** Whether the toast is shown. It hides itself after 3.2 seconds. */
  toastOpen: boolean;
  /**
   * The toast message, or `null` before the first one. It is translated when shown, so it
   * follows a language switch.
   */
  toastMessage: Message | null;
  /** Whether the toast links to the profile favorites. */
  showFavoritesToastLink: boolean;
  /** Hides the toast. */
  closeToast: () => void;
  /**
   * Forks a pattern into a new saved board owned by the current user, and
   * records the fork in storage.
   */
  handleFork: (pattern: ExplorePattern) => void;
  /** Toggles whether the current user has favorited a pattern, in storage. */
  handleFavorite: (name: string, grid: LifeGrid) => void;
}
/**
 * Returns the Explore favorite and fork actions, which update storage and the
 * catalog state and show a toast.
 */
export function useExploreActions(
  catalog: Pick<
    ExploreCatalogState,
    | 'allPatterns'
    | 'currentProfileName'
    | 'setFavoriteHashes'
    | 'setForkOrigins'
    | 'setPatternMetrics'
  >,
): ExploreActions {
  const { t } = useTranslation();
  const { allPatterns, currentProfileName, setFavoriteHashes, setForkOrigins, setPatternMetrics } =
    catalog;
  const [toastOpen, setToastOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<Message | null>(null);
  const [showFavoritesToastLink, setShowFavoritesToastLink] = useState(false);
  const toastHideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  function showToast(message: Message, includeFavoritesLink = false): void {
    setToastMessage(message);
    setShowFavoritesToastLink(includeFavoritesLink);
    setToastOpen(true);
  }

  function closeToast(): void {
    setToastOpen(false);
    if (toastHideTimer.current) clearTimeout(toastHideTimer.current);
  }

  useEffect(() => {
    if (!toastOpen) {
      return;
    }

    if (toastHideTimer.current) clearTimeout(toastHideTimer.current);
    toastHideTimer.current = setTimeout(() => {
      setToastOpen(false);
    }, 3200);

    return () => {
      if (toastHideTimer.current) clearTimeout(toastHideTimer.current);
    };
  }, [toastOpen]);

  function handleFork(pattern: ExplorePattern): void {
    const hash = getPatternHash(pattern.grid);
    const forkBoardId = `${hash}-fork-${Date.now().toString(36)}`;
    const patternName = pattern.name;
    const forkTitle = t('explore.forkTitle', {
      name: patternName,
      suffix: t('explore.forkSuffix'),
    });
    const currentTemplateNames = getSavedTemplateNames();

    setSavedTemplateNames({
      ...currentTemplateNames,
      [forkBoardId]: forkTitle,
    });
    upsertSavedBoard(hash, forkTitle, forkBoardId);
    upsertForkOrigin(forkBoardId, {
      parentHash: hash,
      parentTitle: pattern.name,
      parentSource: pattern.source,
      parentCreatorName: pattern.creatorName,
      forkerName: currentProfileName,
      forkedPatternTitle: forkTitle,
    });
    trackRecentBoard(hash, forkTitle, forkBoardId);
    setForkOrigins(getForkOrigins());
    setPatternMetrics(buildPatternMetrics(allPatterns));
    showToast({ key: 'messages.patternForked', values: { name: patternName } });
  }

  function handleFavorite(patternName: string, patternGrid: LifeGrid): void {
    const hash = getPatternHash(patternGrid);
    const favored = toggleFavoriteBoard(hash, patternName, currentProfileName);
    setFavoriteHashes((current) => {
      const next = new Set(current);
      if (favored) {
        next.add(hash);
      } else {
        next.delete(hash);
      }
      return next;
    });
    setPatternMetrics(buildPatternMetrics(allPatterns));
    if (favored) {
      showToast({ key: 'messages.patternFavorited', values: { name: patternName } }, true);
      return;
    }

    showToast({ key: 'messages.patternUnfavorited', values: { name: patternName } });
  }

  return {
    toastOpen,
    toastMessage,
    showFavoritesToastLink,
    closeToast,
    handleFork,
    handleFavorite,
  };
}
