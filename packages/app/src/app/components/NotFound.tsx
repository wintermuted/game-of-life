import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

/** Tells the user there's no page at this address and links to the home page. */
function NotFound(): React.JSX.Element {
  const { t } = useTranslation();

  return (
    <section className="play-start-layout">
      <header className="profile-header">
        <div>
          <h1 className="profile-title">{t('notFound.title')}</h1>
          <p className="profile-subtitle">{t('notFound.description')}</p>
        </div>
      </header>
      <div>
        <Link className="btn btn-sm btn-primary" to="/">
          {t('notFound.home')}
        </Link>
      </div>
    </section>
  );
}

export default NotFound;
