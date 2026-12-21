import { GameRule, GameRuleKey, GameRules, RULESETS, STANDARD_RULESET } from '@game-of-life/core';
import { useCatalogLabels } from '@game-of-life/ui-patterns';
import { ChangeEvent, MouseEvent, useId, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { getPopoverAnchor } from '../popoverAnchor';

const BIRTH_NOTATION_PREFIX = 'B';
const SURVIVAL_NOTATION_PREFIX = 'S';
const INFO_GLYPH = 'i';

/** Props for {@link RulesPanel}. */
interface Props {
  /** The current rules, each shown as a toggle. */
  rules: GameRules;
  /** Called when the user toggles a rule, with the updated rules. */
  onRulesChange: (rules: GameRules) => void;
  /**
   * The id of the selected ruleset, or `'custom'` for edited rules. Defaults
   * to `'standard'`.
   */
  selectedRulesetId?: string;
  /** Called when the user picks a ruleset, with its id. */
  onRulesetChange?: (rulesetId: string) => void;
  /** Whether the ruleset picker and toggles are off. Defaults to `false`. */
  disabled?: boolean;
  /**
   * Whether to show the panel without its card and heading, for use inside
   * another panel. Defaults to `false`.
   */
  embedded?: boolean;
  /**
   * Whether the rules can't be changed, which disables the ruleset picker and
   * toggles. Defaults to `false`.
   */
  rulesLocked?: boolean;
  /**
   * The classification of the active ruleset, shown in the standard rules
   * heading. Defaults to the standard ruleset's classification.
   */
  activeRulesetClassification?: string;
}

/**
 * Lets the user pick a ruleset and toggle the standard and experimental
 * rules, with a description popover for each rule.
 *
 * Life-like rulesets show their birth and survival notation instead of
 * toggles.
 */
function RulesPanel({
  rules,
  onRulesChange,
  selectedRulesetId = 'standard',
  onRulesetChange,
  disabled = false,
  embedded = false,
  rulesLocked = false,
  activeRulesetClassification = STANDARD_RULESET.classification,
}: Props) {
  const { t } = useTranslation();
  const { rulesetName, ruleName, ruleDescription } = useCatalogLabels();
  const rulesetSelectId = useId();
  const [hoverPopover, setHoverPopover] = useState<null | {
    text: string;
    left: number;
    top: number;
  }>(null);

  const allRuleEntries = Object.entries(rules).filter(
    ([key]) => key !== 'lifeLikeProfile',
  ) as Array<[GameRuleKey, GameRule]>;
  const standardRuleEntries = allRuleEntries.filter(
    ([key]) => !String(key).startsWith('experimental') && key !== 'birth6',
  );
  const experimentalRuleEntries = allRuleEntries.filter(([key]) =>
    String(key).startsWith('experimental'),
  );
  const lifeLikeProfile = rules.lifeLikeProfile;

  const getExperimentalRuleLabel = (ruleName: string): string =>
    ruleName.replace(/^Experimental Species /, '');

  const getRuleDisplayName = (rule: GameRule, isExperimental: boolean): string => {
    return ruleName(rule.id, isExperimental ? getExperimentalRuleLabel(rule.name) : rule.name);
  };

  const getRuleNotation = (ruleId: GameRuleKey): string | null => {
    if (ruleId === 'birth3') return rules.birth6.enabled ? 'B36' : 'B3';
    if (ruleId === 'survival2') return 'S0-1';
    if (ruleId === 'survival3') return 'S2-3';
    if (ruleId === 'death') return 'S4-8';
    return null;
  };

  const getRuleDescription = (ruleId: GameRuleKey): string => {
    if (ruleId === 'birth3' && rules.birth6.enabled) {
      return t('rules.highlifeReproductionDescription');
    }

    const rule = rules[ruleId] as GameRule;
    return ruleDescription(rule.id, rule.description);
  };

  const handleRulesetSelectChange = (event: ChangeEvent<HTMLSelectElement>) => {
    if (onRulesetChange) {
      onRulesetChange(event.target.value);
    }
  };

  const handleToggle = (ruleId: GameRuleKey) => {
    if (rulesLocked || disabled) {
      return;
    }

    const updatedRules = {
      ...rules,
      [ruleId]: {
        ...rules[ruleId],
        enabled: !rules[ruleId].enabled,
      },
    };
    onRulesChange(updatedRules);
  };

  const showPopover = (event: MouseEvent<HTMLSpanElement>, text: string) => {
    setHoverPopover({ text, ...getPopoverAnchor(event.currentTarget) });
  };

  const hidePopover = () => {
    setHoverPopover(null);
  };

  const content = (
    <>
      {!embedded && (
        <div className="card-header">
          <h4>{t('rules.title')}</h4>
        </div>
      )}
      <div
        className={
          embedded ? 'rules-panel-body rules-panel-body-embedded' : 'card-body rules-panel-body'
        }
      >
        <div className="rules-preset-block">
          <label className="rules-preset-select-label" htmlFor={rulesetSelectId}>
            {t('diagnostics.activeRulesetLabel')}
          </label>
          <select
            id={rulesetSelectId}
            className="wm-input rules-preset-select"
            value={selectedRulesetId}
            onChange={handleRulesetSelectChange}
            disabled={disabled || rulesLocked}
          >
            {RULESETS.filter((ruleset) => ruleset.implemented).map((ruleset) => (
              <option key={ruleset.id} value={ruleset.id}>
                {rulesetName(ruleset.id, ruleset.name)}
              </option>
            ))}
            {selectedRulesetId === 'custom' ? (
              <option value="custom">{t('diagnostics.rulesetCustomOption')}</option>
            ) : null}
          </select>
        </div>

        <details className="rules-subsection rules-subsection-collapsible" open>
          <summary className="rules-subsection-summary">
            <h5 className="rules-subsection-heading">
              {t('rules.standardSectionWithClassification', {
                classification: activeRulesetClassification,
              })}
            </h5>
          </summary>
          <div className="rules-subsection-content">
            {lifeLikeProfile ? (
              <div className="wm-toggle-list">
                <div className="rules-toggle-item">
                  <span className="rules-checkbox-main">
                    <span className="rules-checkbox-label">{t('rules.birthLabel')}</span>
                    <code className="rules-rule-notation">
                      {BIRTH_NOTATION_PREFIX}
                      {lifeLikeProfile.birth.join('')}
                    </code>
                  </span>
                </div>
                <div className="rules-toggle-item">
                  <span className="rules-checkbox-main">
                    <span className="rules-checkbox-label">{t('rules.survivalLabel')}</span>
                    <code className="rules-rule-notation">
                      {SURVIVAL_NOTATION_PREFIX}
                      {lifeLikeProfile.survival.join('')}
                    </code>
                  </span>
                </div>
              </div>
            ) : (
              <div className="wm-toggle-list">
                {standardRuleEntries.map(([key, rule]) => (
                  <div key={rule.id} className="rules-toggle-item">
                    <span className="rules-checkbox-main">
                      <label className="rules-checkbox-row">
                        <input
                          type="checkbox"
                          className="rules-checkbox-input"
                          checked={rule.enabled}
                          onChange={() => handleToggle(key)}
                          disabled={disabled || rulesLocked}
                        />
                        <span className="rules-checkbox-label">
                          {getRuleDisplayName(rule, false)}
                        </span>
                        {getRuleNotation(key) ? (
                          <code className="rules-rule-notation">{getRuleNotation(key)}</code>
                        ) : null}
                        {key === 'birth3' && rules.birth6.enabled ? (
                          <span className="rules-rule-tag">{t('rules.highlifeTag')}</span>
                        ) : null}
                      </label>
                      <span className="rules-popover-wrap">
                        <span
                          className="rules-popover-trigger"
                          aria-label={getRuleDescription(key)}
                          role="img"
                          onMouseEnter={(event) => showPopover(event, getRuleDescription(key))}
                          onMouseLeave={hidePopover}
                        >
                          <span
                            className="rules-popover-trigger-icon"
                            aria-hidden="true"
                            translate="no"
                          >
                            {INFO_GLYPH}
                          </span>
                        </span>
                      </span>
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </details>

        {experimentalRuleEntries.length > 0 && (
          <details className="rules-subsection rules-subsection-collapsible" open>
            <summary className="rules-subsection-summary">
              <h5 className="rules-subsection-heading">{t('rules.experimentalSection')}</h5>
            </summary>
            <div className="rules-subsection-content">
              <div className="wm-toggle-list">
                {experimentalRuleEntries.map(([key, rule]) => (
                  <div key={rule.id} className="rules-toggle-item">
                    <span className="rules-checkbox-main">
                      <label className="rules-checkbox-row">
                        <input
                          type="checkbox"
                          className="rules-checkbox-input"
                          checked={rule.enabled}
                          onChange={() => handleToggle(key)}
                          disabled={disabled || rulesLocked}
                        />
                        <span className="rules-checkbox-label">
                          {getRuleDisplayName(rule, true)}
                        </span>
                      </label>
                      <span className="rules-popover-wrap">
                        <span
                          className="rules-popover-trigger"
                          aria-label={ruleDescription(rule.id, rule.description)}
                          role="img"
                          onMouseEnter={(event) =>
                            showPopover(event, ruleDescription(rule.id, rule.description))
                          }
                          onMouseLeave={hidePopover}
                        >
                          <span
                            className="rules-popover-trigger-icon"
                            aria-hidden="true"
                            translate="no"
                          >
                            {INFO_GLYPH}
                          </span>
                        </span>
                      </span>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </details>
        )}
      </div>
      {hoverPopover
        ? createPortal(
            <span
              className="rules-popover-floating"
              role="tooltip"
              style={{ left: `${hoverPopover.left}px`, top: `${hoverPopover.top}px` }}
            >
              {hoverPopover.text}
            </span>,
            document.body,
          )
        : null}
    </>
  );

  if (embedded) {
    return content;
  }

  return <div className="card rules-panel-card">{content}</div>;
}

export default RulesPanel;
