import { Settings } from 'lucide-react';
import { Fragment, type ReactElement, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { PatternLink, type PatternLinkRenderer } from './PatternLink';

/** A row in {@link PatternInfoPanel}'s details list. */
export interface PatternInfoItem {
  /** A unique key for the row. */
  id: string;
  /** The icon shown before the label. */
  icon: ReactNode;
  /** The row label. */
  label: string;
  /** The value shown after the label. */
  value: ReactNode;
  /** Extra content shown under the row. Nothing when omitted. */
  details?: ReactNode;
}

/** A tag shown as a link in {@link PatternInfoPanel}. */
export interface PatternInfoTag {
  /** The tag text. */
  label: string;
  /** The URL the tag links to, such as a filtered catalog. */
  href: string;
}

/** Props for {@link PatternInfoPanel}. */
export interface PatternInfoPanelProps {
  /** The pattern description, which can isolate the names it mentions in markup. */
  description: ReactNode;
  /** The pattern tags. No tag row when empty. */
  tags: readonly PatternInfoTag[];
  /** The URL of the pattern's Wikipedia article. No link when omitted. */
  referenceUrl?: string;
  /** The rows of the details list. */
  items: readonly PatternInfoItem[];
  /** Called when the user clicks the settings button. No button if omitted. */
  onEdit?: () => void;
  /** Renders the tag links. Defaults to {@link PatternLink}. */
  renderLink?: PatternLinkRenderer;
}

/**
 * Shows a pattern's description, tags, reference link and details, with an
 * optional button to edit them.
 */
export function PatternInfoPanel({
  description,
  tags,
  referenceUrl,
  items,
  onEdit,
  renderLink = PatternLink,
}: PatternInfoPanelProps): ReactElement {
  const { t } = useTranslation();
  return (
    <section className="play-about-section" aria-label={t('playground.infoTitle')}>
      <div className="play-about-header-row">
        <h4 className="diagnostics-section-heading">{t('playground.infoTitle')}</h4>
        {onEdit && (
          <button
            className="control-tooltip-trigger play-about-settings-btn"
            type="button"
            onClick={onEdit}
            aria-label={t('playground.editPatternInfo')}
            data-tooltip={t('playground.editPatternInfo')}
          >
            <Settings size={13} aria-hidden="true" />
          </button>
        )}
      </div>
      <div className="play-about-content">
        <p className="play-about-description">{description}</p>
        {tags.length > 0 && (
          <div className="play-about-tags" aria-label={t('playground.tagsLabel')}>
            {tags.map((tag) => (
              <Fragment key={tag.label}>
                {renderLink({
                  href: tag.href,
                  className: 'wm-badge wm-badge-neutral play-about-tag',
                  children: tag.label,
                })}
              </Fragment>
            ))}
          </div>
        )}
        {referenceUrl && (
          <a
            className="play-about-meta-value-link"
            href={referenceUrl}
            target="_blank"
            rel="noreferrer"
          >
            {t('playground.referenceLinkLabel')}
          </a>
        )}
        <div className="play-about-meta-list">
          {items.map(({ id, icon, label, value, details }) => (
            <Fragment key={id}>
              <div className="play-about-meta-item">
                <span className="play-about-meta-icon" aria-hidden="true">
                  {icon}
                </span>
                <span className="play-about-meta-label">{label}</span>
                {value}
              </div>
              {details}
            </Fragment>
          ))}
        </div>
      </div>
    </section>
  );
}
