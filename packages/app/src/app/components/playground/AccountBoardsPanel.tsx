import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Trans, useTranslation } from 'react-i18next';
import type { AccountBoardSnapshot, AccountBoardSummary } from '@game-of-life/api';
import type { useAccountBoards } from './useAccountBoards';
import { useBoardImports } from './useBoardImports';
import { BoardImportsPanel } from './BoardImportsPanel';

/**
 * Lets a signed-in user save, list, load and delete boards stored in their
 * hosted account, and import local boards into it.
 *
 * Renders nothing when hosted identity is disabled. `snapshot` is called to
 * capture the current board when saving, and `onLoad` is called with a board
 * id after the user confirms replacing the current board.
 */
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
  const [deletion, setDeletion] = useState<AccountBoardSummary | null>(null);
  const imports = useBoardImports(
    storage.owner,
    storage.csrf,
    storage.identity.pending ||
      storage.identity.status === 'unavailable' ||
      storage.identity.status === 'loading',
  );
  const busy = storage.pending || imports.pending;
  useEffect(() => {
    setConfirmation(null);
    setDeletion(null);
  }, [storage.owner, storage.csrf]);
  if (storage.identity.status === 'disabled') return null;
  const failed =
    storage.message && !['saved', 'loaded', 'listed', 'deleted'].includes(storage.message);
  return (
    <section className="card card-body" aria-label={t('accountBoards.title')}>
      {storage.editorRecord && (
        <h1>
          <bdi translate="no">{storage.editorRecord.title}</bdi>
        </h1>
      )}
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
              disabled={busy}
              onChange={(event) => storage.setTitle(event.target.value)}
            />
          </label>
          <p>
            <button
              className="btn btn-sm btn-primary"
              type="button"
              disabled={busy || !storage.title.trim()}
              onClick={() => void storage.save(snapshot(), false)}
            >
              {t('accountBoards.saveNew')}
            </button>{' '}
            {storage.target && (
              <button
                className="btn btn-sm btn-secondary-neutral"
                type="button"
                disabled={busy || !storage.title.trim()}
                onClick={() => void storage.save(snapshot(), true)}
              >
                {t('accountBoards.update', { revision: storage.target.revision })}
              </button>
            )}
          </p>
          <button
            className="btn btn-sm btn-secondary-neutral"
            type="button"
            disabled={busy}
            onClick={() => void storage.list()}
          >
            {t('accountBoards.list')}
          </button>
          {storage.records?.length === 0 && <p>{t('accountBoards.empty')}</p>}
          {storage.records && storage.records.length > 0 && (
            <ul>
              {storage.records.map((record) => (
                <li key={record.id}>
                  <Trans
                    i18nKey="accountBoards.recordSummary"
                    values={{ title: record.title, revision: record.revision }}
                    components={{ value: <bdi translate="no" /> }}
                  />{' '}
                  <button
                    className="btn btn-sm btn-secondary-neutral"
                    type="button"
                    disabled={busy}
                    aria-label={t('accountBoards.loadNamed', { title: record.title })}
                    onClick={() => {
                      setDeletion(null);
                      setConfirmation(record.id);
                    }}
                  >
                    {t('accountBoards.load')}
                  </button>{' '}
                  <button
                    className="btn btn-sm btn-danger"
                    type="button"
                    disabled={busy}
                    aria-label={t('accountBoards.deleteNamed', { title: record.title })}
                    onClick={() => {
                      setConfirmation(null);
                      setDeletion(record);
                    }}
                  >
                    {t('accountBoards.delete')}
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
                disabled={busy}
                onClick={() => {
                  void onLoad(confirmation).then(() => setConfirmation(null));
                }}
              >
                {t('accountBoards.confirmLoad')}
              </button>{' '}
              <button
                className="btn btn-sm btn-secondary-neutral"
                type="button"
                disabled={busy}
                onClick={() => setConfirmation(null)}
              >
                {t('accountBoards.cancel')}
              </button>
            </div>
          )}
          {deletion && (
            <div role="group" aria-label={t('accountBoards.confirmDelete')}>
              <p>
                <Trans
                  i18nKey="accountBoards.deleteWarning"
                  values={{
                    title: deletion.title,
                    revision: deletion.revision,
                    destination: storage.owner,
                  }}
                  components={{ value: <bdi translate="no" /> }}
                />
              </p>
              <button
                className="btn btn-sm btn-danger"
                type="button"
                disabled={busy}
                onClick={() => {
                  void storage.remove(deletion).then(() => setDeletion(null));
                }}
              >
                {t('accountBoards.confirmDelete')}
              </button>{' '}
              <button
                className="btn btn-sm btn-secondary-neutral"
                type="button"
                disabled={busy}
                onClick={() => setDeletion(null)}
              >
                {t('accountBoards.cancel')}
              </button>
            </div>
          )}
          <BoardImportsPanel
            imports={imports}
            destination={storage.owner}
            scope={`${storage.owner}:${storage.csrf}`}
            busy={busy}
          />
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
