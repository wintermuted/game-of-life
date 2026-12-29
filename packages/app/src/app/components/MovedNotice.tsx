import type { ReactNode } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useFormatters } from '@game-of-life/i18n';

/** The props of {@link MovedNotice}. */
interface MovedNoticeProps {
  /** The app's new address, ending in a slash. Defaults to the build's `MOVED_TO` setting. */
  to?: string;
  /** The last day this address serves the app, as `YYYY-MM-DD`. Defaults to the build's `MOVED_UNTIL` setting. */
  until?: string;
}

/** Shows the new address as a link, isolated so it keeps its own direction in any language. */
function AddressLink({
  href,
  children,
}: {
  href: string;
  children?: ReactNode;
}): React.JSX.Element {
  return (
    <a href={href}>
      <bdi translate="no">{children}</bdi>
    </a>
  );
}

/**
 * Tells the reader that the app has moved and links to its new address. Asks them to back up their
 * boards here and restore them there, and says when this address stops serving the app. Shows
 * nothing unless the build has a new address, which only the old address's last build has.
 */
export default function MovedNotice({
  to = import.meta.env.MOVED_TO,
  until = import.meta.env.MOVED_UNTIL,
}: MovedNoticeProps): React.JSX.Element | null {
  const { t } = useTranslation();
  const { formatDate } = useFormatters();
  if (!to || !until) return null;
  const date = formatDate(new Date(`${until}T00:00:00Z`), { dateStyle: 'long', timeZone: 'UTC' });
  return (
    <section className="wm-alert wm-alert-info" aria-label={t('moved.label')}>
      <p>
        <strong>
          <Trans
            i18nKey="moved.title"
            values={{ address: new URL(to).host }}
            components={{ value: <AddressLink href={to} /> }}
          />
        </strong>
      </p>
      <p>
        <Trans i18nKey="moved.boards" components={{ backup: <Link to="/settings" /> }} />
      </p>
      <p>{t('moved.until', { date })}</p>
    </section>
  );
}
