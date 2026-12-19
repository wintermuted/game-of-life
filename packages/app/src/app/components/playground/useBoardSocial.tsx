import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toggleFavoriteBoard } from '@game-of-life/api';
import type { Dispatch, SetStateAction } from 'react';
import type { PlaygroundMetadata } from './usePlaygroundMetadata';
import type { BoardNotifications } from './useBoardNotifications';
/** Star and popularity modal state from {@link useBoardSocial}. */
export interface BoardSocial {
  /** Opens the stars or forks list, or closes it with `null`. */
  setActivePopularityModal: Dispatch<SetStateAction<'stars' | 'forks' | null>>;
  /**
   * Stars the current pattern, or asks for confirmation before removing the
   * user's star.
   */
  toggleCurrentPatternStar: () => void;
  /** Whether the remove-star confirmation is open. */
  isRemoveStarConfirmModalOpen: boolean;
  /** Closes the remove-star confirmation and keeps the star. */
  cancelRemoveCurrentPatternStar: () => void;
  /** Removes the user's star and closes the confirmation. */
  confirmRemoveCurrentPatternStar: () => void;
  /** The open popularity list, or `null` when none is open. */
  activePopularityModal: 'stars' | 'forks' | null;
}

/**
 * Returns state and actions for starring the current pattern, stored in the
 * browser, and for the stars and forks lists.
 */
export function useBoardSocial(input: {
  metadata: Pick<
    PlaygroundMetadata,
    'storedProfileName' | 'socialPatternHash' | 'headerTitle' | 'isStarredByCurrentUser'
  >;
  notifications: Pick<BoardNotifications, 'notify'>;
}): BoardSocial {
  const { storedProfileName, socialPatternHash, headerTitle, isStarredByCurrentUser } =
    input.metadata;
  const { notify } = input.notifications;
  const { t } = useTranslation();
  const [isRemoveStarConfirmModalOpen, setIsRemoveStarConfirmModalOpen] = useState(false);

  const [activePopularityModal, setActivePopularityModal] = useState<'stars' | 'forks' | null>(
    null,
  );

  function commitCurrentPatternStarToggle(): void {
    const hash = socialPatternHash;
    if (!hash) return;

    const nextStarred = toggleFavoriteBoard(hash, headerTitle, storedProfileName);
    notify(
      t(nextStarred ? 'messages.patternFavorited' : 'messages.patternUnfavorited', {
        name: headerTitle,
      }),
    );
  }

  function toggleCurrentPatternStar(): void {
    if (isStarredByCurrentUser) {
      setIsRemoveStarConfirmModalOpen(true);
      return;
    }

    commitCurrentPatternStarToggle();
  }

  function cancelRemoveCurrentPatternStar(): void {
    setIsRemoveStarConfirmModalOpen(false);
  }

  function confirmRemoveCurrentPatternStar(): void {
    commitCurrentPatternStarToggle();
    setIsRemoveStarConfirmModalOpen(false);
  }
  return {
    setActivePopularityModal,
    toggleCurrentPatternStar,
    isRemoveStarConfirmModalOpen,
    cancelRemoveCurrentPatternStar,
    confirmRemoveCurrentPatternStar,
    activePopularityModal,
  };
}
