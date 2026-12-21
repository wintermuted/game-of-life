import { useEffect, useEffectEvent, useState } from 'react';
import { GameRules, DEFAULT_RULES } from '@game-of-life/core';
import { useTranslation } from 'react-i18next';
import { upsertSavedBoard } from '@game-of-life/api';
import { useCatalogLabels } from '@game-of-life/ui-patterns';
import { cloneGameRules, getImplementedRulesetById } from './playgroundRules';
import type { PlaygroundBoardState } from './usePlaygroundBoard';
import type { PlaygroundMetadata } from './usePlaygroundMetadata';
import type { BoardNotifications } from './useBoardNotifications';
/** Rule editing and locking actions from {@link usePlaygroundRules}. */
export interface PlaygroundRulesActions {
  /**
   * Applies new rules and saves them to the board's browser record, if it has
   * one. Ignored while the rules are locked.
   */
  handleRulesChange: (newRules: GameRules) => void;
  /**
   * Applies an implemented ruleset by id. Ignored while the rules are locked
   * or if the id is unknown.
   */
  handleRulesetChange: (rulesetId: string) => void;
  /** Opens the unlock confirmation. */
  requestUnlockRules: () => void;
  /** Locks the rules and saves that. Ignored for unsaved boards. */
  lockRules: () => void;
  /** Whether the unlock confirmation is open. */
  isUnlockRulesModalOpen: boolean;
  /** Closes the unlock confirmation and keeps the rules locked. */
  closeUnlockRulesModal: () => void;
  /** Unlocks the rules, saves that and closes the confirmation. */
  confirmUnlockRules: () => void;
}

/**
 * Returns actions for changing, locking and unlocking the playground rules.
 *
 * When the URL names a saved board, also loads that board's rules and lock
 * setting, defaulting to the standard rules, locked.
 */
export function usePlaygroundRules(input: {
  board: Pick<PlaygroundBoardState, 'rules' | 'isRulesLocked' | 'setIsRulesLocked' | 'updateRules'>;
  metadata: Pick<
    PlaygroundMetadata,
    'currentBoardId' | 'savedBoardForCurrent' | 'savedBoardForRoute' | 'isUnsavedEditableBoard'
  >;
  notifications: Pick<BoardNotifications, 'notify'>;
}): PlaygroundRulesActions {
  const { rules, isRulesLocked, setIsRulesLocked, updateRules } = input.board;
  const { currentBoardId, savedBoardForCurrent, savedBoardForRoute, isUnsavedEditableBoard } =
    input.metadata;
  const { notify } = input.notifications;
  const { t } = useTranslation();
  const { rulesetName } = useCatalogLabels();
  const [isUnlockRulesModalOpen, setIsUnlockRulesModalOpen] = useState(false);

  const applySavedBoardRules = useEffectEvent(() => {
    const nextRules = savedBoardForRoute?.rules
      ? cloneGameRules(savedBoardForRoute.rules)
      : cloneGameRules(DEFAULT_RULES);
    updateRules(nextRules);
    setIsRulesLocked(savedBoardForRoute?.rulesLocked ?? true);
  });

  useEffect(() => {
    if (!currentBoardId) {
      return;
    }

    applySavedBoardRules();
  }, [currentBoardId, savedBoardForRoute?.updatedAt]);

  function handleRulesChange(newRules: GameRules): void {
    if (isRulesLocked) {
      return;
    }

    console.info('Rules updated', newRules);
    updateRules(newRules);

    if (savedBoardForCurrent) {
      upsertSavedBoard(
        savedBoardForCurrent.hash,
        savedBoardForCurrent.title,
        savedBoardForCurrent.boardId ?? savedBoardForCurrent.hash,
        savedBoardForCurrent.category,
        savedBoardForCurrent.description,
        savedBoardForCurrent.visibility,
        savedBoardForCurrent.tags,
        newRules,
        isRulesLocked,
      );
    }
  }

  function handleRulesetChange(rulesetId: string): void {
    if (isRulesLocked) {
      return;
    }

    const ruleset = getImplementedRulesetById(rulesetId);
    if (!ruleset) {
      return;
    }

    const nextRules = cloneGameRules(ruleset.rules);
    handleRulesChange(nextRules);
    notify(
      t('messages.rulesetApplied', {
        name: rulesetName(ruleset.id, ruleset.name),
        classification: ruleset.classification,
      }),
    );
  }

  function requestUnlockRules(): void {
    setIsUnlockRulesModalOpen(true);
  }

  function closeUnlockRulesModal(): void {
    setIsUnlockRulesModalOpen(false);
  }

  function confirmUnlockRules(): void {
    setIsUnlockRulesModalOpen(false);
    setIsRulesLocked(false);

    if (savedBoardForCurrent) {
      upsertSavedBoard(
        savedBoardForCurrent.hash,
        savedBoardForCurrent.title,
        savedBoardForCurrent.boardId ?? savedBoardForCurrent.hash,
        savedBoardForCurrent.category,
        savedBoardForCurrent.description,
        savedBoardForCurrent.visibility,
        savedBoardForCurrent.tags,
        rules,
        false,
      );
    }
  }

  function lockRules(): void {
    if (isUnsavedEditableBoard) {
      return;
    }

    setIsRulesLocked(true);

    if (savedBoardForCurrent) {
      upsertSavedBoard(
        savedBoardForCurrent.hash,
        savedBoardForCurrent.title,
        savedBoardForCurrent.boardId ?? savedBoardForCurrent.hash,
        savedBoardForCurrent.category,
        savedBoardForCurrent.description,
        savedBoardForCurrent.visibility,
        savedBoardForCurrent.tags,
        rules,
        true,
      );
    }
  }
  return {
    handleRulesChange,
    handleRulesetChange,
    requestUnlockRules,
    lockRules,
    isUnlockRulesModalOpen,
    closeUnlockRulesModal,
    confirmUnlockRules,
  };
}
