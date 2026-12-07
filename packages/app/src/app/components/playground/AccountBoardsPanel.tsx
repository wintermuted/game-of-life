import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { AccountBoardSnapshot } from '@game-of-life/api';
import type { useAccountBoards } from './useAccountBoards';

export function AccountBoardsPanel({
  storage,
  snapshot,
  onLoad,
}: {
  storage: ReturnType<typeof useAccountBoards>;
  snapshot: () => Omit<AccountBoardSnapshot, 'title'>;
  onLoad: (id: string) => Promise<void>;
}): React.JSX.Element | null {
  const { t } = useTranslation();
  const [confirmation, setConfirmation] = useState<string | null>(null);
  useEffect(() => setConfirmation(null), [storage.owner]);
  if (storage.identity.status === 'disabled') return null;
  const failed = storage.message && !['saved', 'loaded', 'listed'].includes(storage.message);
  return (
    <section className="card card-body" aria-label={t('accountBoards.title')}>
      {storage.editorRecord && <h1>{storage.editorRecord.title}</h1>}
      <h2>{t('accountBoards.title')}</h2>
      <p>{t('accountBoards.separate')}</p>
      {storage.editorRecord && !storage.target && (
        <p role="status">{t('accountBoards.detached')}</p>
      )}
      {!storage.owner ? (
        <p role="status">
          {t(`account.${storage.identity.status}`)} <Link to="/account">{t('account.title')}</Link>
        </p>
      ) : (
        <>
          <label className="wm-input-label">
            {t('accountBoards.name')}
            <input
              className="wm-input"
              value={storage.title}
              disabled={storage.pending}
              onChange={(event) => storage.setTitle(event.target.value)}
            />
          </label>
          <p>
            <button
              className="btn btn-sm btn-primary"
              type="button"
              disabled={storage.pending || !storage.title.trim()}
              onClick={() => void storage.save(snapshot(), false)}
            >
              {t('accountBoards.saveNew')}
            </button>{' '}
            {storage.target && (
              <button
                className="btn btn-sm btn-secondary-neutral"
                type="button"
                disabled={storage.pending || !storage.title.trim()}
                onClick={() => void storage.save(snapshot(), true)}
              >
                {t('accountBoards.update', { revision: storage.target.revision })}
              </button>
            )}
          </p>
          <button
            className="btn btn-sm btn-secondary-neutral"
            type="button"
            disabled={storage.pending}
            onClick={() => void storage.list()}
          >
            {t('accountBoards.list')}
          </button>
          {storage.records?.length === 0 && <p>{t('accountBoards.empty')}</p>}
          {storage.records && storage.records.length > 0 && (
            <ul>
              {storage.records.map((record) => (
                <li key={record.id}>
                  {record.title} — {t('accountBoards.revision', { revision: record.revision })}{' '}
                  <button
                    className="btn btn-sm btn-secondary-neutral"
                    type="button"
                    disabled={storage.pending}
                    aria-label={t('accountBoards.loadNamed', { title: record.title })}
                    onClick={() => setConfirmation(record.id)}
                  >
                    {t('accountBoards.load')}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {confirmation && (
            <div role="group" aria-label={t('accountBoards.confirmLoad')}>
              <p>{t('accountBoards.replaceWarning')}</p>
              <button
                className="btn btn-sm btn-primary"
                type="button"
                disabled={storage.pending}
                onClick={() => {
                  void onLoad(confirmation).then(() => setConfirmation(null));
                }}
              >
                {t('accountBoards.confirmLoad')}
              </button>{' '}
              <button
                className="btn btn-sm btn-secondary-neutral"
                type="button"
                disabled={storage.pending}
                onClick={() => setConfirmation(null)}
              >
                {t('accountBoards.cancel')}
              </button>
            </div>
          )}
        </>
      )}
      <p role={failed ? 'alert' : 'status'} aria-live="polite">
        {storage.pending
          ? t('accountBoards.pending')
          : storage.message
            ? t(`accountBoards.${storage.message}`)
            : ''}
      </p>
    </section>
  );
}
