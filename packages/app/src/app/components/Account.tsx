import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useIdentity } from '../identity/IdentityContext';

export default function Account({ signOut = false }: { signOut?: boolean }): React.JSX.Element {
  const { t } = useTranslation();
  const { status, session, pending, failed, refresh, start } = useIdentity();
  return (
    <div className="profile-layout">
      <header className="profile-header">
        <div>
          <h1 className="profile-title">{t(signOut ? 'signOut.title' : 'account.title')}</h1>
          <p className="profile-subtitle">{t('account.localBoards')}</p>
        </div>
        <Link className="btn btn-sm btn-secondary-neutral" to="/play/select">
          {t('account.continuePlaying')}
        </Link>
      </header>
      <section className="card card-body" aria-label={t('account.session')}>
        <h2>{t('account.session')}</h2>
        <p role="status" aria-live="polite">
          {t(`account.${pending ? 'redirecting' : status}`)}
        </p>
        {failed && <p role="alert">{t('account.failure')}</p>}
        {status === 'authenticated' && !pending && (
          <>
            <p>{t('account.identityOnly')}</p>
            <dl className="profile-details-grid">
              <div>
                <dt>{t('account.appIdentity')}</dt>
                <dd>{session?.userId}</dd>
              </div>
            </dl>
            <p>{t('account.logoutScope')}</p>
            <button
              className="btn btn-sm btn-secondary-neutral"
              type="button"
              onClick={() => void start('logout')}
            >
              {t('nav.signOut')}
            </button>
          </>
        )}
        {status === 'anonymous' && !pending && (
          <button
            className="btn btn-sm btn-primary"
            type="button"
            onClick={() => void start('login')}
          >
            {t('account.signIn')}
          </button>
        )}
        {status !== 'disabled' && !pending && status !== 'loading' && (
          <p>
            <button
              className="btn btn-sm btn-secondary-neutral"
              type="button"
              onClick={() => void refresh()}
            >
              {t('account.checkSession')}
            </button>
          </p>
        )}
        <p>
          {t('account.profileNote')} <Link to="/profile">{t('account.localProfile')}</Link>
        </p>
      </section>
    </div>
  );
}
