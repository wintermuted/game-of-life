import { useState, useEffect } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import type { useBoardImports } from './useBoardImports';

/**
 * Lets the user pick local boards and import them into their hosted account
 * after confirming the destination.
 *
 * `destination` names the account shown in the confirmation, `scope` resets
 * the confirmation whenever it changes, and `busy` disables the controls.
 */
export function BoardImportsPanel({
  imports,
  destination,
  scope,
  busy,
}: {
  imports: ReturnType<typeof useBoardImports>;
  destination: string;
  scope: string;
  busy: boolean;
}): React.JSX.Element {
  const { t } = useTranslation();
  const [confirming, setConfirming] = useState(false);
  useEffect(() => setConfirming(false), [scope]);
  const selected =
    imports.items?.filter((item) => item.selected && item.outcome !== 'imported').length ?? 0;
  return (
    <div>
      <h3>{t('accountBoards.importTitle')}</h3>
      <p>{t('accountBoards.importNote')}</p>
      <button
        className="btn btn-sm btn-secondary-neutral"
        type="button"
        disabled={busy}
        onClick={() => {
          setConfirming(false);
          imports.browse();
        }}
      >
        {t('accountBoards.chooseLocal')}
      </button>
      {imports.items?.length === 0 && <p>{t('accountBoards.localEmpty')}</p>}
      {imports.items && imports.items.length > 0 && (
        <fieldset disabled={busy}>
          <legend>{t('accountBoards.selectLocal')}</legend>
          <ul className="wm-checkbox-filter-group">
            {imports.items.map((item, index) => (
              <li key={index}>
                <label className="wm-checkbox-filter-label">
                  <input
                    type="checkbox"
                    checked={item.selected}
                    disabled={item.outcome === 'imported'}
                    onChange={() => {
                      setConfirming(false);
                      imports.toggle(index);
                    }}
                  />{' '}
                  <span className="wm-checkbox-filter-name">
                    <bdi translate="no">{item.source.title}</bdi>
                  </span>
                </label>{' '}
                <span
                  role={['notImported', 'imported'].includes(item.outcome) ? 'status' : 'alert'}
                >
                  {t(`accountBoards.${item.outcome}`)}
                </span>
              </li>
            ))}
          </ul>
          {!confirming ? (
            <button
              className="btn btn-sm btn-primary"
              type="button"
              disabled={!selected}
              onClick={() => setConfirming(true)}
            >
              {t('accountBoards.reviewImport')}
            </button>
          ) : (
            <div role="group" aria-label={t('accountBoards.confirmImport')}>
              <p>
                <Trans
                  i18nKey="accountBoards.importDestination"
                  count={selected}
                  values={{ destination }}
                  components={{ value: <bdi translate="no" /> }}
                />
              </p>
              <button
                className="btn btn-sm btn-primary"
                type="button"
                disabled={!selected}
                onClick={() => {
                  setConfirming(false);
                  void imports.start();
                }}
              >
                {t('accountBoards.confirmImport')}
              </button>{' '}
              <button
                className="btn btn-sm btn-secondary-neutral"
                type="button"
                onClick={() => setConfirming(false)}
              >
                {t('accountBoards.cancel')}
              </button>
            </div>
          )}
        </fieldset>
      )}
      <p role={imports.message ? 'alert' : 'status'} aria-live="polite">
        {imports.pending
          ? t('accountBoards.importPending')
          : imports.message
            ? t(`accountBoards.${imports.message}`)
            : ''}
      </p>
    </div>
  );
}
