import { GameRule, GameRuleKey, GameRules, DEFAULT_RULES, RULESETS } from '@game-of-life/core';
import { RulesetSelectionId } from './playgroundTypes';
/**
 * Returns a deep copy of a rule set with every default rule present.
 *
 * Rules missing from `rules` are filled in from the defaults, and each rule
 * keeps its default `id`.
 */
export function cloneGameRules(rules: GameRules): GameRules {
  const defaults = Object.entries(DEFAULT_RULES) as Array<[GameRuleKey, GameRule]>;
  const nextRules = Object.fromEntries(
    defaults.map(([ruleKey, defaultRule]) => {
      const sourceRule = rules[ruleKey] ?? defaultRule;
      return [ruleKey, { ...defaultRule, ...sourceRule, id: defaultRule.id }];
    }),
  ) as unknown as GameRules;

  if (rules.lifeLikeProfile) {
    nextRules.lifeLikeProfile = {
      birth: [...rules.lifeLikeProfile.birth],
      survival: [...rules.lifeLikeProfile.survival],
    };
  }

  return nextRules;
}

/**
 * Returns whether two rule sets enable the same rules and have the same
 * life-like birth and survival profile. Other rule fields are ignored.
 */
export function areRuleConfigurationsEquivalent(left: GameRules, right: GameRules): boolean {
  const defaults = Object.entries(DEFAULT_RULES) as Array<[GameRuleKey, GameRule]>;

  const togglesMatch = defaults.every(([ruleKey]) => {
    const leftRule = left[ruleKey];
    const rightRule = right[ruleKey];
    return Boolean(leftRule?.enabled) === Boolean(rightRule?.enabled);
  });

  const profilesMatch =
    JSON.stringify(left.lifeLikeProfile ?? null) === JSON.stringify(right.lifeLikeProfile ?? null);
  return togglesMatch && profilesMatch;
}

/**
 * Returns the id of the first implemented ruleset equivalent to `rules`, or
 * `'custom'` if none matches.
 */
export function detectRulesetSelection(rules: GameRules): RulesetSelectionId {
  for (const ruleset of RULESETS) {
    if (!ruleset.implemented) {
      continue;
    }

    if (areRuleConfigurationsEquivalent(rules, ruleset.rules)) {
      return ruleset.id as RulesetSelectionId;
    }
  }

  return 'custom';
}

/**
 * Returns the implemented ruleset with an id, or `undefined` if there is none
 * or it isn't implemented.
 */
export function getImplementedRulesetById(
  rulesetId: string,
): (typeof RULESETS)[number] | undefined {
  return RULESETS.find((ruleset) => ruleset.id === rulesetId && ruleset.implemented);
}
