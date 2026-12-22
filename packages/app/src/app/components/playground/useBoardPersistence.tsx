import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  setSavedTemplateNames,
  upsertSavedBoard,
  upsertForkOrigin,
  trackRecentBoard,
} from '@game-of-life/api';
import { PatternSource, NameModalMode, DraftSaveModalMode } from './playgroundTypes';
import { getDescriptiveTags } from '../../util/patternMetadata';
import type { Dispatch, SetStateAction } from 'react';
import type { PlaygroundBoardState } from './usePlaygroundBoard';
import type { PlaygroundMetadata } from './usePlaygroundMetadata';
import type { BoardSocial } from './useBoardSocial';
import type { BoardNotifications } from './useBoardNotifications';
/** Board saving and naming state from {@link useBoardPersistence}. */
export interface BoardPersistence {
  /**
   * Saves the board to browser storage and adds it to the recent boards.
   *
   * Unless `options.skipPrompt` is `true`, asks for a title with
   * `window.prompt` when `saveAs` is `true` or the board has no saved name,
   * and does nothing if the user cancels or enters a blank title. Other
   * `options` set the saved title, category, description, tags and
   * visibility. Unsaved boards are saved with their rules locked.
   */
  saveTemplate: (
    saveAs: boolean,
    options?: {
      skipPrompt?: boolean;
      category?: string;
      title?: string;
      description?: string;
      tags?: string[];
      visibility?: 'public' | 'private';
    },
  ) => void;
  /** Opens the board details dialog, filled from the current board. */
  openDraftSaveConfirmModal: (mode: DraftSaveModalMode) => void;
  /** Opens the rename dialog. Does nothing for system patterns. */
  openEditNameModal: () => void;
  /** Whether the rename or fork name dialog is open. */
  isEditNameModalOpen: boolean;
  /** The name typed in the name dialog. */
  patternNameDraft: string;
  /** Sets {@link BoardPersistence.patternNameDraft}. */
  setPatternNameDraft: Dispatch<SetStateAction<string>>;
  /** Whether the name dialog renames the board or names a fork. */
  nameModalMode: NameModalMode;
  /** Closes the name dialog without saving. */
  closeEditNameModal: () => void;
  /**
   * Saves the typed name: renames the board, or saves a fork with a new board
   * id and opens it. Closes the dialog without saving if the name is blank.
   */
  confirmEditNameModal: () => void;
  /** Whether the board details dialog is open. */
  isDraftSaveConfirmModalOpen: boolean;
  /** Whether the details dialog saves a new board or edits one. */
  draftSaveModalMode: DraftSaveModalMode;
  /** The name typed in the details dialog. */
  draftSaveName: string;
  /** Sets {@link BoardPersistence.draftSaveName}. */
  setDraftSaveName: Dispatch<SetStateAction<string>>;
  /** The category picked in the details dialog. */
  draftSaveCategory: string;
  /** Sets {@link BoardPersistence.draftSaveCategory}. */
  setDraftSaveCategory: Dispatch<SetStateAction<string>>;
  /** The description typed in the details dialog. */
  draftSaveDescription: string;
  /** Sets {@link BoardPersistence.draftSaveDescription}. */
  setDraftSaveDescription: Dispatch<SetStateAction<string>>;
  /** The comma-separated tags typed in the details dialog. */
  draftSaveTags: string;
  /** Sets {@link BoardPersistence.draftSaveTags}. */
  setDraftSaveTags: Dispatch<SetStateAction<string>>;
  /** The visibility picked in the details dialog. */
  draftSaveVisibility: 'public' | 'private';
  /** Sets {@link BoardPersistence.draftSaveVisibility}. */
  setDraftSaveVisibility: Dispatch<SetStateAction<'public' | 'private'>>;
  /** Closes the details dialog and resets its fields. */
  closeDraftSaveConfirmModal: () => void;
  /**
   * Saves the board with the dialog's details and closes it. Does nothing if
   * the name is blank or the category isn't one of the options.
   */
  confirmDraftSave: () => void;
  /** Opens the name dialog to fork the board, closing any popularity modal. */
  openForkNameModal: () => void;
}

/**
 * Returns state and actions for saving, renaming and forking the playground
 * board in browser storage.
 *
 * Also adds the current board to the recent boards whenever its grid, id or
 * title changes, unless `accountBoard` is `true`.
 */
export function useBoardPersistence(input: {
  accountBoard?: boolean;
  board: Pick<PlaygroundBoardState, 'rules' | 'isRulesLocked' | 'setIsRulesLocked'>;
  metadata: Pick<
    PlaygroundMetadata,
    | 'selectedRulesetId'
    | 'activeRulesetName'
    | 'savedTemplateNames'
    | 'setSavedTemplateNamesState'
    | 'storedProfileName'
    | 'currentGridHash'
    | 'effectivePatternHash'
    | 'savedBoardForCurrent'
    | 'savedBoardCategory'
    | 'savedBoardDescription'
    | 'savedBoardTags'
    | 'currentPatternMetadata'
    | 'isSystemPattern'
    | 'socialPatternHash'
    | 'presetTitle'
    | 'isUnsavedEditableBoard'
    | 'unsavedBoardDefaultName'
    | 'headerTitle'
    | 'uncategorizedCategory'
    | 'draftCategoryOptions'
    | 'patternCategoryLabel'
    | 'infoAuthorValue'
    | 'infoSourceTag'
  >;
  social: Pick<BoardSocial, 'setActivePopularityModal'>;
  notifications: Pick<BoardNotifications, 'notify'>;
}): BoardPersistence {
  const { rules, isRulesLocked, setIsRulesLocked } = input.board;
  const {
    selectedRulesetId,
    activeRulesetName,
    savedTemplateNames,
    setSavedTemplateNamesState,
    storedProfileName,
    currentGridHash,
    effectivePatternHash,
    savedBoardForCurrent,
    savedBoardCategory,
    savedBoardDescription,
    savedBoardTags,
    currentPatternMetadata,
    isSystemPattern,
    socialPatternHash,
    presetTitle,
    isUnsavedEditableBoard,
    unsavedBoardDefaultName,
    headerTitle,
    uncategorizedCategory,
    draftCategoryOptions,
    patternCategoryLabel,
    infoAuthorValue,
    infoSourceTag,
  } = input.metadata;
  const { setActivePopularityModal } = input.social;
  const { notify } = input.notifications;
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [isEditNameModalOpen, setIsEditNameModalOpen] = useState(false);

  const [isDraftSaveConfirmModalOpen, setIsDraftSaveConfirmModalOpen] = useState(false);

  const [draftSaveModalMode, setDraftSaveModalMode] = useState<DraftSaveModalMode>('save');

  const [draftSaveName, setDraftSaveName] = useState('');

  const [draftSaveCategory, setDraftSaveCategory] = useState('');

  const [draftSaveDescription, setDraftSaveDescription] = useState('');

  const [draftSaveTags, setDraftSaveTags] = useState('');

  const [draftSaveVisibility, setDraftSaveVisibility] = useState<'public' | 'private'>('public');

  const [patternNameDraft, setPatternNameDraft] = useState('');

  const [nameModalMode, setNameModalMode] = useState<NameModalMode>('rename');

  function persistSavedTemplateNames(next: Record<string, string>): void {
    setSavedTemplateNamesState(next);
    setSavedTemplateNames(next);
  }

  function saveTemplate(
    saveAs: boolean,
    options?: {
      skipPrompt?: boolean;
      category?: string;
      title?: string;
      description?: string;
      tags?: string[];
      visibility?: 'public' | 'private';
    },
  ): void {
    const hash = effectivePatternHash;
    if (!hash) return;

    let nextTitle =
      options?.title?.trim() || savedTemplateNames[hash] || presetTitle || unsavedBoardDefaultName;

    if (!options?.skipPrompt && (saveAs || !savedTemplateNames[hash])) {
      const entered = window.prompt(t('playground.savePrompt'), nextTitle);
      if (entered === null) return;
      const trimmed = entered.trim();
      if (!trimmed) return;
      nextTitle = trimmed;
    }

    persistSavedTemplateNames({
      ...savedTemplateNames,
      [hash]: nextTitle,
    });
    const shouldLockRules = isUnsavedEditableBoard ? true : isRulesLocked;
    upsertSavedBoard(
      currentGridHash,
      nextTitle,
      hash,
      options?.category,
      options?.description,
      options?.visibility,
      options?.tags,
      rules,
      shouldLockRules,
    );
    if (isUnsavedEditableBoard) {
      setIsRulesLocked(true);
    }
    trackRecentBoard(currentGridHash, nextTitle, hash);
    notify({ key: 'messages.templateSaved' });
  }

  function openDraftSaveConfirmModal(mode: DraftSaveModalMode): void {
    setDraftSaveModalMode(mode);
    setDraftSaveName(headerTitle);
    setDraftSaveCategory(savedBoardCategory || patternCategoryLabel || uncategorizedCategory);
    setDraftSaveDescription(savedBoardDescription || '');
    setDraftSaveTags(savedBoardTags.join(', '));
    setDraftSaveVisibility(savedBoardForCurrent?.visibility ?? 'public');
    setIsDraftSaveConfirmModalOpen(true);
  }

  function closeDraftSaveConfirmModal(): void {
    setIsDraftSaveConfirmModalOpen(false);
    setDraftSaveModalMode('save');
    setDraftSaveName('');
    setDraftSaveCategory(uncategorizedCategory);
    setDraftSaveDescription('');
    setDraftSaveTags('');
    setDraftSaveVisibility('public');
  }

  function confirmDraftSave(): void {
    const normalizedName = draftSaveName.trim();
    const normalizedCategory = draftSaveCategory.trim();
    const parsedTags = getDescriptiveTags(
      Array.from(
        new Set(
          draftSaveTags
            .split(',')
            .map((tag) => tag.trim())
            .filter((tag) => tag.length > 0),
        ),
      ),
      [
        normalizedCategory,
        infoSourceTag,
        draftSaveVisibility === 'public'
          ? t('playground.visibilityPublic')
          : t('playground.visibilityPrivate'),
        infoAuthorValue,
        activeRulesetName,
        selectedRulesetId,
      ],
    );
    if (
      !normalizedName ||
      !normalizedCategory ||
      !draftCategoryOptions.includes(normalizedCategory)
    )
      return;
    saveTemplate(false, {
      skipPrompt: true,
      title: normalizedName,
      category: normalizedCategory,
      description: draftSaveDescription.trim(),
      tags: parsedTags,
      visibility: draftSaveVisibility,
    });
    closeDraftSaveConfirmModal();
  }

  function openEditNameModal(): void {
    if (isSystemPattern) {
      return;
    }

    setNameModalMode('rename');
    setPatternNameDraft(headerTitle);
    setIsEditNameModalOpen(true);
  }

  function openForkNameModal(): void {
    setNameModalMode('fork');
    setPatternNameDraft(
      t('playground.forkedBoardTitle', { name: headerTitle, suffix: t('playground.forkSuffix') }),
    );
    setActivePopularityModal(null);
    setIsEditNameModalOpen(true);
  }

  function closeEditNameModal(): void {
    setIsEditNameModalOpen(false);
  }

  function confirmEditNameModal(): void {
    const trimmed = patternNameDraft.trim();
    if (!trimmed) {
      closeEditNameModal();
      return;
    }

    if (nameModalMode === 'fork') {
      const forkBoardId = `fork-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

      persistSavedTemplateNames({
        ...savedTemplateNames,
        [forkBoardId]: trimmed,
      });
      upsertSavedBoard(
        currentGridHash,
        trimmed,
        forkBoardId,
        undefined,
        undefined,
        undefined,
        undefined,
        rules,
        isRulesLocked,
      );
      upsertForkOrigin(forkBoardId, {
        parentHash: socialPatternHash,
        parentTitle: headerTitle,
        parentSource: (currentPatternMetadata?.source ?? 'user') as PatternSource,
        parentCreatorName: currentPatternMetadata?.creatorName,
        forkerName: storedProfileName,
        forkedPatternTitle: trimmed,
      });
      trackRecentBoard(currentGridHash, trimmed, forkBoardId);
      notify({ key: 'messages.patternForked', values: { name: headerTitle } });
      closeEditNameModal();
      navigate(
        `/play?pattern=${encodeURIComponent(currentGridHash)}&board=${encodeURIComponent(forkBoardId)}`,
      );
      return;
    }

    const hash = effectivePatternHash;
    if (!hash) {
      closeEditNameModal();
      return;
    }

    persistSavedTemplateNames({
      ...savedTemplateNames,
      [hash]: trimmed,
    });
    upsertSavedBoard(
      currentGridHash,
      trimmed,
      hash,
      undefined,
      undefined,
      undefined,
      undefined,
      rules,
      isRulesLocked,
    );
    trackRecentBoard(currentGridHash, trimmed, hash);
    notify({ key: 'messages.templateSaved' });
    closeEditNameModal();
  }

  useEffect(() => {
    if (input.accountBoard) return;
    if (!effectivePatternHash) return;
    trackRecentBoard(currentGridHash, headerTitle, effectivePatternHash);
  }, [currentGridHash, effectivePatternHash, headerTitle, input.accountBoard]);
  return {
    saveTemplate,
    openDraftSaveConfirmModal,
    openEditNameModal,
    isEditNameModalOpen,
    patternNameDraft,
    setPatternNameDraft,
    nameModalMode,
    closeEditNameModal,
    confirmEditNameModal,
    isDraftSaveConfirmModalOpen,
    draftSaveModalMode,
    draftSaveName,
    setDraftSaveName,
    draftSaveCategory,
    setDraftSaveCategory,
    draftSaveDescription,
    setDraftSaveDescription,
    draftSaveTags,
    setDraftSaveTags,
    draftSaveVisibility,
    setDraftSaveVisibility,
    closeDraftSaveConfirmModal,
    confirmDraftSave,
    openForkNameModal,
  };
}
