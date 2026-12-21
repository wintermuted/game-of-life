import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

/** Props for {@link PatternMetadataBadges}. */
export interface PatternMetadataBadgesProps {
  /** The pattern category. */
  category: string;
  /** The id of the pattern's ruleset, passed to `onRulesetSelect`. */
  rulesetId: string;
  /** The ruleset name shown on its badge. */
  rulesetLabel: string;
  /** The pattern tags. No tag row when empty. */
  tags: readonly string[];
  /** Called when the user clicks the category badge, with the category. */
  onCategorySelect: (category: string) => void;
  /** Called when the user clicks the ruleset badge, with the ruleset id. */
  onRulesetSelect: (rulesetId: string) => void;
  /** Called when the user clicks a tag badge, with the tag. */
  onTagSelect: (tag: string) => void;
}

// DEDUPLICATE-LATER: ExplorePatternTable retains its cell-specific badge markup.
/**
 * Shows a pattern's category, ruleset and tags as badges the user can click
 * to filter by them.
 */
export function PatternMetadataBadges({
  category,
  rulesetId,
  rulesetLabel,
  tags,
  onCategorySelect,
  onRulesetSelect,
  onTagSelect,
}: PatternMetadataBadgesProps): ReactElement {
  const { t } = useTranslation();
  return (
    <div className="explore-pattern-detail-rows">
      <div className="explore-pattern-category-row">
        <button
          className="wm-badge wm-badge-neutral explore-filter-badge"
          type="button"
          aria-label={t('explore.labelWithValue', {
            label: t('explore.categoryFilterLabel'),
            value: category,
          })}
          onClick={() => onCategorySelect(category)}
        >
          {category}
        </button>
      </div>
      <div className="explore-pattern-ruleset-row">
        <button
          className="wm-badge wm-badge-neutral explore-pattern-ruleset-badge explore-filter-badge"
          type="button"
          aria-label={t('explore.labelWithValue', {
            label: t('explore.rulesetFilterLabel'),
            value: rulesetLabel,
          })}
          onClick={() => onRulesetSelect(rulesetId)}
        >
          {rulesetLabel}
        </button>
      </div>
      {tags.length > 0 && (
        <div className="explore-pattern-tag-row">
          {tags.map((tag) => (
            <button
              key={tag}
              className="wm-badge wm-badge-neutral explore-pattern-tag explore-filter-badge"
              type="button"
              aria-label={t('explore.labelWithValue', {
                label: t('explore.tagFilterLabel'),
                value: tag,
              })}
              onClick={() => onTagSelect(tag)}
            >
              {tag}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
