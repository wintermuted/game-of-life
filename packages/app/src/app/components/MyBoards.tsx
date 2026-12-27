import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Trans, useTranslation } from 'react-i18next';
import { useFormatters } from '@game-of-life/i18n';
import type { AccountBoardSummary } from '@game-of-life/api';
import { useAccountBoards } from './playground/useAccountBoards';
import { useBoardImports } from './playground/useBoardImports';
import { BoardImportsPanel } from './playground/BoardImportsPanel';

/** The playground URL for an empty board in edit mode. */
export const emptyEditorPath = '/play?pattern=e30%3D&mode=edit';

/**
 * Lets a signed-in user list, open, delete and import their account boards.
 *
 * Lists the boards once per signed-in session; later refreshes are explicit.
 */
export default function MyBoards(): React.JSX.Element {
  const { t } = useTranslation();
  const { formatDate } = useFormatters();
  const navigate = useNavigate();
  const storage = useAccountBoards();
  const [deletion, setDeletion] = useState<AccountBoardSummary | null>(null);
  const imports = useBoardImports(
    storage.owner,
    storage.csrf,
    storage.identity.pending ||
      storage.identity.status === 'unavailable' ||
      storage.identity.status === 'loading',
  );
  const busy = storage.pending || imports.pending;
  const { owner, csrf, list } = storage;
  useEffect(() => {
    setDeletion(null);
    if (owner && csrf) void list();
    // List once per signed-in session; later refreshes are explicit.
    // oxlint-disable-next-line react/exhaustive-deps
  }, [owner, csrf]);
  const failed =
    storage.message && !['saved', 'loaded', 'listed', 'deleted'].includes(storage.message);
  const status = storage.identity.pending ? 'redirecting' : storage.identity.status;
  return (
    <div className="profile-layout">
      <header className="profile-header">
        <div>
          <h1 className="profile-title">{t('myBoards.title')}</h1>
          <p className="profile-subtitle">{t('myBoards.subtitle')}</p>
        </div>
        <Link className="btn btn-sm btn-secondary-neutral" to={emptyEditorPath}>
          {t('myBoards.newBoard')}
        </Link>
      </header>
      <section className="card card-body" aria-label={t('myBoards.title')}>
        {!owner ? (
          <>
            <p role="status">{t(`account.${status}`)}</p>
            {status === 'anonymous' && (
              <button
                className="btn btn-sm btn-primary"
                type="button"
                onClick={() => void storage.identity.start('login')}
              >
                {t('account.signIn')}
              </button>
            )}
          </>
        ) : (
          <>
            <p>
              <button
                className="btn btn-sm btn-secondary-neutral"
                type="button"
                disabled={busy}
                onClick={() => void storage.list()}
              >
                {t('myBoards.refresh')}
              </button>
            </p>
            {storage.records?.length === 0 && <p>{t('accountBoards.empty')}</p>}
            {storage.records && storage.records.length > 0 && (
              <div className="profile-boards-table-wrap">
                <table className="profile-boards-table">
                  <thead>
                    <tr>
                      <th scope="col">{t('myBoards.name')}</th>
                      <th scope="col">{t('myBoards.updated')}</th>
                      <th scope="col">{t('myBoards.actions')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {storage.records.map((record) => (
                      <tr key={record.id}>
                        <td>
                          <bdi translate="no">{record.title}</bdi>{' '}
                          <small>
                            {t('accountBoards.revision', { revision: record.revision })}
                          </small>
                        </td>
                        <td>
                          <time dateTime={record.updatedAt}>
                            {formatDate(new Date(record.updatedAt), {
                              dateStyle: 'medium',
                              timeStyle: 'short',
                            })}
                          </time>
                        </td>
                        <td>
                          <button
                            className="btn btn-sm btn-primary"
                            type="button"
                            disabled={busy}
                            aria-label={t('myBoards.openNamed', { title: record.title })}
                            onClick={() =>
                              navigate(emptyEditorPath, { state: { accountBoard: record.id } })
                            }
                          >
                            {t('myBoards.open')}
                          </button>{' '}
                          <button
                            className="btn btn-sm btn-danger"
                            type="button"
                            disabled={busy}
                            aria-label={t('accountBoards.deleteNamed', { title: record.title })}
                            onClick={() => setDeletion(record)}
                          >
                            {t('accountBoards.delete')}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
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
                      destination: owner,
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
              destination={owner}
              scope={`${owner}:${storage.csrf}`}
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
        <p>
          {t('myBoards.browserNote')} <Link to="/profile">{t('account.localProfile')}</Link>
        </p>
      </section>
    </div>
  );
}
