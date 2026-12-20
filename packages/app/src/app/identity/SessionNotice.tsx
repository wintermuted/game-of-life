import { useTranslation } from 'react-i18next';
import { useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { useIdentity } from './useIdentity';

/**
 * Shows a session notice when the session is about to expire, the session
 * service is unavailable, or the user was signed out, and lets the user stay
 * signed in or check the session again. Shows nothing while sign-in or
 * sign-out is in progress, and only the expiry warning on account pages.
 */
export function SessionNotice(): React.JSX.Element | null {
  const { t } = useTranslation();
  const { status, warning, pending, staySignedIn, continuing, refresh } = useIdentity();
  const { pathname } = useLocation();
  const signedIn = useRef(false);
  if (status === 'authenticated') signedIn.current = true;
  const accountPage = pathname === '/account' || pathname === '/sign-out';
  if (
    pending ||
    (!warning &&
      (accountPage || (status !== 'unavailable' && !(status === 'anonymous' && signedIn.current))))
  )
    return null;
  return (
    <section aria-label={t('account.session')}>
      <div className="card card-body">
        <p role="status" aria-live="polite">
          {t(
            warning
              ? 'account.idleWarning'
              : status === 'unavailable'
                ? 'account.unavailable'
                : 'account.anonymous',
          )}
        </p>
        <p>{t('account.editsKept')}</p>
        {warning && (
          <button
            className="btn btn-sm btn-primary"
            type="button"
            disabled={continuing}
            onClick={() => void staySignedIn()}
          >
            {t('account.staySignedIn')}
          </button>
        )}
        {status === 'unavailable' && (
          <button
            className="btn btn-sm btn-secondary-neutral"
            type="button"
            onClick={() => void refresh()}
          >
            {t('account.checkSession')}
          </button>
        )}
      </div>
    </section>
  );
}
