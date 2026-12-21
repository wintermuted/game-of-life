import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { translateOrDefault } from '@game-of-life/i18n';

/** Translated names and descriptions for the engine's rulesets and rules. */
export interface CatalogLabels {
  /**
   * Returns the display name of a ruleset.
   *
   * @param id - The ruleset's stable ID, such as `highlife`.
   * @param fallback - The English name that ships with the ruleset.
   */
  rulesetName: (id: string, fallback: string) => string;
  /**
   * Returns the display name of a rule.
   *
   * @param id - The rule's stable ID, such as `survival2`.
   * @param fallback - The English name to use when the catalogs have none.
   */
  ruleName: (id: string, fallback: string) => string;
  /**
   * Returns the description of a rule.
   *
   * @param id - The rule's stable ID, such as `survival2`.
   * @param fallback - The English description that ships with the rule.
   */
  ruleDescription: (id: string, fallback: string) => string;
}

/**
 * Returns functions that translate the names and descriptions the engine ships with, looking them
 * up by stable ID in the `rulesetNames`, `ruleNames` and `ruleDescriptions` catalog sections.
 */
export function useCatalogLabels(): CatalogLabels {
  const { t } = useTranslation();
  return useMemo(
    () => ({
      rulesetName: (id, fallback) => translateOrDefault(t, `rulesetNames.${id}`, fallback),
      ruleName: (id, fallback) => translateOrDefault(t, `ruleNames.${id}`, fallback),
      ruleDescription: (id, fallback) => translateOrDefault(t, `ruleDescriptions.${id}`, fallback),
    }),
    [t],
  );
}
