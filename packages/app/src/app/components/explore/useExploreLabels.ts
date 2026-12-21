import { useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { RULESETS } from '@game-of-life/core';
import { useCatalogLabels } from '@game-of-life/ui-patterns';
import { getDescriptiveTags } from '../../util/patternMetadata';
import {
  CUSTOM_RULESET_ID,
  SYSTEM_AUTHOR_KEY,
  UNKNOWN_USER_AUTHOR_KEY,
  type ExplorePattern,
  type QueryOptions,
} from './exploreTypes';
import { getPatternAuthorKey, getPatternRulesetId } from './exploreCatalog';
/**
 * The Explore filter options and the translated labels for their values.
 *
 * The category, author and tag options start with `all`; the ruleset options
 * are the implemented rulesets plus `CUSTOM_RULESET_ID`.
 */
export interface ExploreLabels extends QueryOptions {
  /** Returns the display label for an author key. */
  getAuthorLabel: (key: string) => string;
  /**
   * Returns the display label for a ruleset id, or the id itself when the
   * ruleset is unknown.
   */
  getRulesetLabel: (id: string) => string;
  /**
   * Returns up to three of a pattern's tags, without tags that repeat its
   * other metadata.
   */
  getPatternTags: (pattern: ExplorePattern) => string[];
}
/** Returns the Explore filter options and label functions for the patterns. */
export function useExploreLabels(allPatterns: ExplorePattern[]): ExploreLabels {
  const { t } = useTranslation();
  const { rulesetName } = useCatalogLabels();
  const getAuthorLabel = useCallback(
    (authorKey: string): string => {
      if (authorKey === SYSTEM_AUTHOR_KEY) {
        return t('patternSource.system');
      }

      if (authorKey === UNKNOWN_USER_AUTHOR_KEY) {
        return t('patternSource.user');
      }

      return authorKey;
    },
    [t],
  );

  const getRulesetLabel = useCallback(
    (rulesetId: string): string => {
      if (rulesetId === CUSTOM_RULESET_ID) return t('explore.rulesetCustom');
      if (rulesetId === 'standard') return t('diagnostics.rulesetStandardOption');
      if (rulesetId === 'highlife') return t('diagnostics.rulesetHighlifeOption');
      const ruleset = RULESETS.find((candidate) => candidate.id === rulesetId);
      return ruleset
        ? t('rulesetLabel', {
            name: rulesetName(ruleset.id, ruleset.name),
            classification: ruleset.classification,
          })
        : rulesetId;
    },
    [rulesetName, t],
  );

  const getPatternTags = useCallback(
    (pattern: ExplorePattern): string[] => {
      const sourceLabel =
        pattern.source === 'system' ? t('patternSource.system') : t('patternSource.user');
      const visibilityLabel =
        pattern.visibility === 'private'
          ? t('playground.visibilityPrivate')
          : t('playground.visibilityPublic');
      const rulesetId = getPatternRulesetId(pattern);
      return getDescriptiveTags(pattern.tags ?? [], [
        pattern.category,
        sourceLabel,
        visibilityLabel,
        pattern.creatorName ?? '',
        rulesetId,
        getRulesetLabel(rulesetId),
      ]).slice(0, 3);
    },
    [getRulesetLabel, t],
  );

  const categoryOptions = useMemo(() => {
    return ['all', ...Array.from(new Set(allPatterns.map((pattern) => pattern.category)))];
  }, [allPatterns]);

  const authorOptions = useMemo(() => {
    const uniqueAuthorKeys = new Set<string>();
    for (const pattern of allPatterns) {
      uniqueAuthorKeys.add(getPatternAuthorKey(pattern));
    }

    return ['all', ...Array.from(uniqueAuthorKeys)];
  }, [allPatterns]);

  const rulesetOptions = useMemo(
    () => [
      ...RULESETS.filter((ruleset) => ruleset.implemented).map((ruleset) => ruleset.id),
      CUSTOM_RULESET_ID,
    ],
    [],
  );

  const tagOptions = useMemo(
    () => [
      'all',
      ...Array.from(new Set(allPatterns.flatMap((pattern) => getPatternTags(pattern)))),
    ],
    [allPatterns, getPatternTags],
  );

  return useMemo(
    () => ({
      getAuthorLabel,
      getRulesetLabel,
      getPatternTags,
      categoryOptions,
      authorOptions,
      rulesetOptions,
      tagOptions,
    }),
    [
      getAuthorLabel,
      getRulesetLabel,
      getPatternTags,
      categoryOptions,
      authorOptions,
      rulesetOptions,
      tagOptions,
    ],
  );
}
