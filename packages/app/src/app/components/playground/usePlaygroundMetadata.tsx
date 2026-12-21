import { useEffect, useState } from 'react';
import { LifeGrid, RULESETS, patterns } from '@game-of-life/core';
import { encodeGridToBase64 } from '@game-of-life/util';
import { useTranslation } from 'react-i18next';
import { useFormatters } from '@game-of-life/i18n';
import { useCatalogLabels } from '@game-of-life/ui-patterns';
import {
  ensureSeededSocialData,
  getFavoriteBoards,
  getForkOrigins,
  getForkOrigin,
  getStoredProfileUser,
  getSavedBoards,
  getSavedTemplateNames,
  hashToGrid,
  SavedBoardRecord,
  ForkOriginRecord,
  type AccountBoardSummary,
} from '@game-of-life/api';
import { RulesetSelectionId, PlayPatternMetadata } from './playgroundTypes';
import { detectRulesetSelection } from './playgroundRules';
import {
  getBoardHref,
  getGridSignature,
  getPatternHashFromURL,
  getBoardIdFromURL,
  getCatalogPatternNameFromURL,
  toCreatorSlug,
} from './playgroundRoute';
import { knownPatternMetadataByHash } from './playgroundCatalog';
import { getDescriptiveTags } from '../../util/patternMetadata';
import type { Dispatch, SetStateAction } from 'react';
import type { PlaygroundBoardState } from './usePlaygroundBoard';
/** Details about the board in the playground, from usePlaygroundMetadata. */
export interface PlaygroundMetadata {
  /** Catalog or fork details for the pattern, if it's a known one. */
  currentPatternMetadata: PlayPatternMetadata | undefined;
  /** Whether the board is a built-in, read-only pattern. */
  isSystemPattern: boolean;
  /** The `board` id in the URL, or `null` for none or an account board. */
  currentBoardId: string | null;
  /** The browser-saved record for {@link effectivePatternHash}, if any. */
  savedBoardForCurrent: SavedBoardRecord | undefined;
  /** The browser-saved record for {@link currentBoardId}, if any. */
  savedBoardForRoute: SavedBoardRecord | undefined;
  /** Whether the board is an unsaved draft that isn't a system pattern. */
  isUnsavedEditableBoard: boolean;
  /** The id of the ruleset matching the rules, or `custom`. */
  selectedRulesetId: RulesetSelectionId;
  /** The display name of the selected ruleset. */
  activeRulesetName: string;
  /** Saved board titles keyed by board hash. */
  savedTemplateNames: Record<string, string>;
  /** Replaces {@link savedTemplateNames}. */
  setSavedTemplateNamesState: Dispatch<SetStateAction<Record<string, string>>>;
  /** The local profile's name, or a "you" label if it has none. */
  storedProfileName: string;
  /** The `pattern` hash in the URL, or the encoded current grid. */
  currentGridHash: string;
  /** The key for saved and social data: account, fork, board or grid hash. */
  effectivePatternHash: string;
  /** The saved board's trimmed category, or `null` if blank. */
  savedBoardCategory: string | null;
  /** The saved board's trimmed description, or `null` if blank. */
  savedBoardDescription: string | null;
  /** The saved board's tags, or an empty array. */
  savedBoardTags: string[];
  /** The hash that stars and forks are counted against. */
  socialPatternHash: string;
  /** The name of the built-in pattern the grid matches, if any. */
  presetTitle: string;
  /** The default title for a new board, with the profile name and date. */
  unsavedBoardDefaultName: string;
  /** The title shown in the header. */
  headerTitle: string;
  /** The translated "Uncategorized" label. */
  uncategorizedCategory: string;
  /** The categories offered when saving a draft. */
  draftCategoryOptions: string[];
  /** The board's category label, or `null` for an unsaved draft. */
  patternCategoryLabel: string | null;
  /** The author shown in the info panel. */
  infoAuthorValue: string;
  /** The translated source label: system or user. */
  infoSourceTag: string;
  /** Whether the local profile has starred the board. */
  isStarredByCurrentUser: boolean;
  /** Where the board was forked from, or `null` if it isn't a fork. */
  forkOrigin: ForkOriginRecord | null;
  /** Whether the board isn't an account board, has no board id and no title. */
  isUnsavedDraftBoard: boolean;
  /** How many times the board has been starred. */
  patternStars: number;
  /** How many times the board has been forked. */
  patternForks: number;
  /** The classification of the selected ruleset. */
  activeRulesetClassification: string;
  /** Whether the user may change the board's rules. */
  canManageGameRules: boolean;
  /** The board's creator label, or `null` for an unsaved draft. */
  patternCreatorLabel: string | null;
  /** A link to the creator's profile, or `null` for unknown patterns. */
  authorProfileHref: string | null;
  /** A link to explore the board's category, or `null` with none. */
  categoryExploreHref: string | null;
  /** A link to explore the selected ruleset. */
  rulesetExploreHref: string;
  /** A link to the board this was forked from, or `null` if not a fork. */
  forkParentHref: string | null;
  /** The category shown in the info panel. */
  infoCategoryValue: string;
  /** The description shown in the info panel. */
  infoDescriptionValue: string;
  /** The tags shown in the info panel. */
  infoTags: string[];
  /** Returns the explore page link for an info panel tag. */
  getInfoTagExploreHref: (tag: string) => string;
  /** The boards forked from this one. */
  forkedByRecords: {
    boardId: string;
    boardHash: string;
    boardGrid: LifeGrid;
    forker: string;
    pattern: string;
    forkedAt: string;
    updatedAt: string;
    stars: number;
  }[];
  /** Returns a play link; adds `boardId` only if it differs from `hash`. */
  getBoardHref: (hash: string, boardId?: string) => string;
  /** The names of the users who starred the board. */
  starredByUsers: string[];
}

/** Returns details about the playground board from the URL and storage. */
export function usePlaygroundMetadata(input: {
  board: Pick<PlaygroundBoardState, 'currentPattern' | 'rules'>;
  accountBoard?: AccountBoardSummary | null;
}): PlaygroundMetadata {
  const { currentPattern, rules } = input.board;
  const { t } = useTranslation();
  const { formatDate } = useFormatters();
  const { rulesetName } = useCatalogLabels();
  const selectedRulesetId = detectRulesetSelection(rules);

  const selectedRulesetDefinition = RULESETS.find((ruleset) => ruleset.id === selectedRulesetId);

  const activeRulesetClassification =
    selectedRulesetId === 'custom'
      ? t('diagnostics.rulesetCustomClassification')
      : (selectedRulesetDefinition?.classification ?? t('diagnostics.rulesetCustomClassification'));

  const activeRulesetName =
    selectedRulesetId === 'custom'
      ? t('diagnostics.rulesetCustomOption')
      : selectedRulesetDefinition
        ? rulesetName(selectedRulesetDefinition.id, selectedRulesetDefinition.name)
        : t('diagnostics.rulesetCustomOption');

  const [savedTemplateNames, setSavedTemplateNamesState] = useState<Record<string, string>>(() =>
    getSavedTemplateNames(),
  );

  const presetTitleBySignature = patterns.reduce<Record<string, string>>((acc, pattern) => {
    acc[getGridSignature(pattern.grid)] = pattern.name;
    return acc;
  }, {});

  const storedProfileName = getStoredProfileUser().name || t('playground.youUserLabel');

  const currentPatternHash = input.accountBoard ? null : getPatternHashFromURL();
  const currentGridHash = currentPatternHash || encodeGridToBase64(currentPattern);
  const currentBoardId = input.accountBoard ? null : getBoardIdFromURL();
  const activeForkRecord = currentBoardId ? getForkOrigin(currentBoardId) : null;

  const effectivePatternHash = input.accountBoard
    ? `account:${input.accountBoard.id}`
    : (activeForkRecord?.hash ?? currentBoardId ?? currentGridHash);

  const savedBoards = input.accountBoard ? [] : getSavedBoards();

  const savedBoardsByBoardId = savedBoards.reduce<
    Record<string, ReturnType<typeof getSavedBoards>[number]>
  >((acc, entry) => {
    acc[entry.boardId ?? entry.hash] = entry;
    return acc;
  }, {});

  const savedBoardForCurrent = savedBoardsByBoardId[effectivePatternHash];

  const savedBoardForRoute = currentBoardId ? savedBoardsByBoardId[currentBoardId] : undefined;

  const savedBoardCategory = savedBoardForCurrent?.category?.trim() || null;

  const savedBoardDescription = savedBoardForCurrent?.description?.trim() || null;

  const savedBoardTags = savedBoardForCurrent?.tags ?? [];

  const catalogPatternName = input.accountBoard ? null : getCatalogPatternNameFromURL();

  const catalogPatternMetadata = catalogPatternName
    ? Object.values(knownPatternMetadataByHash).find(
        (pattern) => pattern.source === 'system' && pattern.name === catalogPatternName,
      )
    : undefined;

  const currentPatternMetadata = input.accountBoard
    ? undefined
    : activeForkRecord
      ? {
          hash: activeForkRecord.hash,
          name:
            getSavedTemplateNames()[activeForkRecord.hash] ||
            activeForkRecord.forkedPatternTitle ||
            t('playground.forkedBoardTitle', {
              name: activeForkRecord.parentTitle,
              suffix: t('playground.forkSuffix'),
            }),
          category:
            knownPatternMetadataByHash[activeForkRecord.parentHash]?.category ??
            t('playground.categoryUnknown'),
          source: 'user' as const,
          creatorName: activeForkRecord.forkerName || storedProfileName,
          favoriteCount: 0,
          forkCount: getForkOrigins().filter((entry) => entry.parentHash === activeForkRecord.hash)
            .length,
        }
      : (catalogPatternMetadata ?? knownPatternMetadataByHash[effectivePatternHash]);

  useEffect(() => {
    ensureSeededSocialData(
      Object.values(knownPatternMetadataByHash).map((pattern) => ({
        hash: pattern.hash,
        title: pattern.name,
        source: pattern.source,
        creatorName: pattern.creatorName,
      })),
    );
  }, []);

  const isSystemPattern = currentPatternMetadata?.source === 'system';

  const isCurrentUserPattern =
    currentPatternMetadata?.source === 'user' &&
    currentPatternMetadata.creatorName === storedProfileName;

  const socialPatternHash = isSystemPattern ? currentPatternMetadata.hash : effectivePatternHash;

  const forkOrigin = activeForkRecord ?? getForkOrigin(effectivePatternHash);

  const currentGridSignature = getGridSignature(currentPattern);

  const presetTitle = presetTitleBySignature[currentGridSignature];

  const savedTitle = savedTemplateNames[effectivePatternHash];

  const isUnsavedDraftBoard = !input.accountBoard && !currentBoardId && !savedTitle;

  const isUnsavedEditableBoard = isUnsavedDraftBoard && !isSystemPattern;

  const canManageGameRules = Boolean(
    input.accountBoard ||
    activeForkRecord ||
    savedBoardForRoute ||
    savedBoardForCurrent ||
    (!currentPatternMetadata && isUnsavedDraftBoard) ||
    isCurrentUserPattern,
  );

  const emptyBoardHash = encodeGridToBase64({});

  const isUnsavedEmptyBoard =
    isUnsavedDraftBoard &&
    currentGridHash === emptyBoardHash &&
    Object.keys(currentPattern).length === 0;

  const todayLabel = formatDate(new Date(), { year: 'numeric', month: 'short', day: 'numeric' });

  const unsavedBoardDefaultName = t('playground.newGameName', {
    name: storedProfileName,
    date: todayLabel,
  });

  const headerTitle =
    input.accountBoard?.title ||
    (isUnsavedEmptyBoard
      ? unsavedBoardDefaultName
      : savedTitle || currentPatternMetadata?.name || presetTitle || unsavedBoardDefaultName);

  const uncategorizedCategory = t('playground.categoryUncategorized');

  const supportedDraftCategories = Array.from(
    new Set(
      Object.values(knownPatternMetadataByHash)
        .map((pattern) => pattern.category)
        .filter((category) => category.trim().length > 0),
    ),
  ).sort((left, right) => left.localeCompare(right));

  const draftCategoryOptions = [...supportedDraftCategories, uncategorizedCategory];

  const patternCategoryLabel = currentPatternMetadata
    ? savedBoardCategory || currentPatternMetadata.category || t('playground.categoryUnknown')
    : isUnsavedDraftBoard
      ? null
      : savedBoardCategory || t('playground.categoryUnknown');

  const patternCreatorLabel = currentPatternMetadata
    ? currentPatternMetadata.source === 'system'
      ? t('patternSource.system')
      : (currentPatternMetadata.creatorName ?? t('patternSource.user'))
    : isUnsavedDraftBoard
      ? null
      : t('patternSource.user');

  const authorProfileHref = currentPatternMetadata
    ? currentPatternMetadata.source === 'system'
      ? '/profile?creator=system'
      : `/profile?creator=${encodeURIComponent(toCreatorSlug(currentPatternMetadata.creatorName ?? 'user'))}`
    : null;

  const categoryExploreHref = patternCategoryLabel
    ? `/explore?category=${encodeURIComponent(patternCategoryLabel)}`
    : null;

  const rulesetExploreHref = `/explore?ruleset=${encodeURIComponent(selectedRulesetId)}`;

  const forkParentHref = forkOrigin
    ? (() => {
        const params = new URLSearchParams({ pattern: forkOrigin.parentHash });
        if (forkOrigin.parentSource === 'system') {
          params.set('catalog', forkOrigin.parentTitle);
        }
        const parentRulesetId = patterns.find(
          (pattern) => encodeGridToBase64(pattern.grid) === forkOrigin.parentHash,
        )?.rulesetId;
        if (parentRulesetId) {
          params.set('ruleset', parentRulesetId);
        }
        return `/play?${params.toString()}`;
      })()
    : null;

  const infoDescriptionBase =
    currentPatternMetadata?.source === 'system' && patternCategoryLabel
      ? t('playground.infoDescriptionSystem', { category: patternCategoryLabel })
      : currentPatternMetadata?.creatorName && patternCategoryLabel && patternCreatorLabel
        ? t('playground.infoDescriptionUser', {
            category: patternCategoryLabel,
            creator: patternCreatorLabel,
          })
        : '';

  const infoDescription =
    !isUnsavedDraftBoard && infoDescriptionBase
      ? forkOrigin
        ? `${infoDescriptionBase} ${t('playground.infoDescriptionForked', { name: forkOrigin.parentTitle })}`
        : infoDescriptionBase
      : '';

  const effectiveDescription =
    savedBoardDescription ||
    currentPatternMetadata?.description ||
    (!isUnsavedDraftBoard ? infoDescription : '');

  const infoAuthorValue = patternCreatorLabel ?? storedProfileName;

  const infoCategoryValue = patternCategoryLabel ?? uncategorizedCategory;

  const infoDescriptionValue =
    effectiveDescription ||
    t('playground.infoDescriptionUser', { category: infoCategoryValue, creator: infoAuthorValue });

  const infoSourceTag =
    currentPatternMetadata?.source === 'system'
      ? t('patternSource.system')
      : t('patternSource.user');

  const infoVisibilityTag =
    isSystemPattern || savedBoardForCurrent?.visibility === 'public'
      ? t('playground.visibilityPublic')
      : t('playground.visibilityPrivate');

  const candidateInfoTags =
    savedBoardTags.length > 0 ? savedBoardTags : (currentPatternMetadata?.tags ?? []);

  const infoTags = getDescriptiveTags(candidateInfoTags, [
    infoCategoryValue,
    infoSourceTag,
    infoVisibilityTag,
    infoAuthorValue,
    activeRulesetName,
    selectedRulesetId,
  ]);

  function getInfoTagExploreHref(tag: string): string {
    if (tag === infoCategoryValue) {
      return `/explore?category=${encodeURIComponent(infoCategoryValue)}`;
    }

    if (tag === infoSourceTag) {
      return `/explore?source=${isSystemPattern ? 'system' : 'user'}`;
    }

    return `/explore?tag=${encodeURIComponent(tag)}`;
  }

  const favoriteRecordsForPattern = isUnsavedEditableBoard
    ? []
    : getFavoriteBoards().filter((entry) => entry.hash === socialPatternHash);

  const patternStars = favoriteRecordsForPattern.length;

  const patternForks = isUnsavedEditableBoard
    ? 0
    : getForkOrigins().filter((entry) => entry.parentHash === socialPatternHash).length;

  const isStarredByCurrentUser = favoriteRecordsForPattern.some(
    (entry) => (entry.actorName || storedProfileName) === storedProfileName,
  );

  const starredByUsers = getFavoriteBoards()
    .filter((entry) => entry.hash === socialPatternHash)
    .map((entry) => entry.actorName || storedProfileName);

  const forkOrigins = getForkOrigins().filter((entry) => entry.parentHash === socialPatternHash);

  const forkRecordsFromStorage = forkOrigins.map((entry) => {
    const savedBoard = savedBoardsByBoardId[entry.hash];
    const boardHash = savedBoard?.hash ?? currentGridHash;
    const boardGrid = hashToGrid(boardHash) ?? currentPattern;
    const forkingPatternTitle =
      savedTemplateNames[entry.hash] ||
      savedBoard?.title ||
      knownPatternMetadataByHash[entry.hash]?.name ||
      t('playground.unknownForkPattern');

    return {
      boardId: entry.hash,
      boardHash,
      boardGrid,
      forker: entry.forkerName || storedProfileName,
      pattern: entry.forkedPatternTitle || forkingPatternTitle,
      forkedAt: formatDate(new Date(entry.createdAt)),
      updatedAt: formatDate(new Date(savedBoard?.updatedAt ?? entry.createdAt)),
      stars: getFavoriteBoards().filter((favoriteEntry) => favoriteEntry.hash === entry.hash)
        .length,
    };
  });

  const forkedByRecords = forkRecordsFromStorage;

  return {
    currentPatternMetadata,
    isSystemPattern,
    currentBoardId,
    savedBoardForCurrent,
    savedBoardForRoute,
    isUnsavedEditableBoard,
    selectedRulesetId,
    activeRulesetName,
    savedTemplateNames,
    setSavedTemplateNamesState,
    storedProfileName,
    currentGridHash,
    effectivePatternHash,
    savedBoardCategory,
    savedBoardDescription,
    savedBoardTags,
    socialPatternHash,
    presetTitle,
    unsavedBoardDefaultName,
    headerTitle,
    uncategorizedCategory,
    draftCategoryOptions,
    patternCategoryLabel,
    infoAuthorValue,
    infoSourceTag,
    isStarredByCurrentUser,
    forkOrigin,
    isUnsavedDraftBoard,
    patternStars,
    patternForks,
    activeRulesetClassification,
    canManageGameRules,
    patternCreatorLabel,
    authorProfileHref,
    categoryExploreHref,
    rulesetExploreHref,
    forkParentHref,
    infoCategoryValue,
    infoDescriptionValue,
    infoTags,
    getInfoTagExploreHref,
    forkedByRecords,
    getBoardHref,
    starredByUsers,
  };
}
