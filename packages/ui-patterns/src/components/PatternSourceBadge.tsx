import { Cpu, User } from 'lucide-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

/** Props for {@link PatternSourceBadge}. */
export interface PatternSourceBadgeProps {
  /** Whether the pattern is built in (`'system'`) or made by a user. */
  source: 'system' | 'user';
  /** The creator's name for user patterns. Defaults to a generic label. */
  creatorName?: string;
  /**
   * Called when the user clicks the badge, with its source. The badge isn't
   * clickable when omitted.
   */
  onSelect?: (source: 'system' | 'user') => void;
}

// DEDUPLICATE-LATER: ProfileBoardSection has separate static source badges.
/** Shows whether a pattern is built in or made by a user, as a badge. */
export function PatternSourceBadge({
  source,
  creatorName,
  onSelect,
}: PatternSourceBadgeProps): ReactElement {
  const { t } = useTranslation();
  const sourceLabel = t(source === 'system' ? 'patternSource.system' : 'patternSource.user');
  const label = source === 'user' ? (creatorName ?? sourceLabel) : sourceLabel;
  const Icon = source === 'user' ? User : Cpu;
  const filterLabel = t('explore.labelWithValue', {
    label: t('explore.sourceFilterLabel'),
    value: sourceLabel,
  });
  const content = (
    <span className="pattern-source-badge-content">
      <Icon size={11} aria-hidden="true" />
      <span>
        <bdi translate={label === sourceLabel ? undefined : 'no'}>{label}</bdi>
      </span>
    </span>
  );
  return onSelect ? (
    <button
      className="wm-badge wm-badge-neutral explore-filter-badge"
      type="button"
      aria-label={label === sourceLabel ? filterLabel : `${label} (${filterLabel})`}
      onClick={() => onSelect(source)}
    >
      {content}
    </button>
  ) : (
    <span className="wm-badge wm-badge-neutral">{content}</span>
  );
}
