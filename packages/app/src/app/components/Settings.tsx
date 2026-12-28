import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  BrowserStorageMode,
  clearActiveBrowserStorageData,
  getBrowserStorageMode,
  getRecentBoards,
  getSavedBoards,
  getSavedTemplateNames,
  getStoredProfileUser,
  getFavoriteBoards,
  setBrowserStorageMode,
} from '@game-of-life/api';
import { Message, messageText } from '../../i18n/message';
import { BackupRestore } from './BackupRestore';

/** A storage action's result, numbered so that repeating an action announces it again. */
interface StorageStatus {
  /** The text that says what happened. */
  message: Message;
  /** The number of storage actions so far, which starts at 1. */
  id: number;
}

/** Returns everything the app keeps in browser storage, for display. */
function buildStorageSnapshot(mode: BrowserStorageMode) {
  return {
    mode,
    savedTemplateNames: getSavedTemplateNames(),
    savedBoards: getSavedBoards(),
    recentBoards: getRecentBoards(),
    favoriteBoards: getFavoriteBoards(),
    profileUser: getStoredProfileUser(),
  };
}

/**
 * Lets the user choose local or session browser storage, clear the active
 * storage, see what is stored, and back up and restore it.
 */
function Settings() {
  const { t } = useTranslation();
  const storageTitleId = useId();
  const [mode, setMode] = useState<BrowserStorageMode>(() => getBrowserStorageMode());
  const [status, setStatus] = useState<StorageStatus | null>(null);
  const [snapshot, setSnapshot] = useState(() => buildStorageSnapshot(getBrowserStorageMode()));

  function announce(message: Message): void {
    setStatus((previous) => ({ message, id: (previous?.id ?? 0) + 1 }));
  }

  function handleModeChange(nextMode: BrowserStorageMode): void {
    setBrowserStorageMode(nextMode);
    setMode(nextMode);
    announce({ key: 'settings.messages.storageSaved' });
    setSnapshot(buildStorageSnapshot(nextMode));
  }

  function handleClearData(): void {
    clearActiveBrowserStorageData();
    announce({ key: 'settings.messages.activeDataCleared' });
    setSnapshot(buildStorageSnapshot(mode));
  }

  function handleRestored(): void {
    const restoredMode = getBrowserStorageMode();
    setMode(restoredMode);
    setSnapshot(buildStorageSnapshot(restoredMode));
  }

  return (
    <div className="profile-layout">
      <header className="profile-header">
        <div>
          <h1 className="profile-title">{t('settings.title')}</h1>
          <p className="profile-subtitle">{t('settings.stubDescription')}</p>
        </div>
      </header>

      <section className="card card-body profile-card" aria-labelledby={storageTitleId}>
        <h2 id={storageTitleId} className="settings-section-title">
          {t('settings.storage.title')}
        </h2>
        <p className="profile-persistence-note">{t('settings.storage.description')}</p>

        <div
          className="settings-options-grid"
          role="radiogroup"
          aria-label={t('settings.storage.title')}
        >
          <label className="settings-option-card">
            <input
              type="radio"
              name="storage-mode"
              value="local"
              checked={mode === 'local'}
              onChange={() => handleModeChange('local')}
            />
            <span className="settings-option-text">
              <strong>{t('settings.storage.local')}</strong>
              <small>{t('settings.storage.localHint')}</small>
            </span>
          </label>
          <label className="settings-option-card">
            <input
              type="radio"
              name="storage-mode"
              value="session"
              checked={mode === 'session'}
              onChange={() => handleModeChange('session')}
            />
            <span className="settings-option-text">
              <strong>{t('settings.storage.session')}</strong>
              <small>{t('settings.storage.sessionHint')}</small>
            </span>
          </label>
        </div>

        <div className="settings-actions-row">
          <button
            className="btn btn-sm btn-secondary-neutral"
            type="button"
            onClick={handleClearData}
          >
            {t('settings.storage.clearActive')}
          </button>
        </div>

        {/* Always rendered, so screen readers announce its text when it changes. A new span for
            each action announces a repeated message again. */}
        <p className="settings-status-line" role="status">
          {status ? <span key={status.id}>{messageText(t, status.message)}</span> : null}
        </p>

        <div className="settings-storage-summary">
          <h3 className="settings-summary-title">{t('settings.storage.summaryTitle')}</h3>
          <pre
            className="settings-storage-json"
            dir="ltr"
            aria-label={t('settings.storage.summaryTitle')}
          >
            <code translate="no">{JSON.stringify(snapshot, null, 2)}</code>
          </pre>
        </div>

        <p className="profile-persistence-note">{t('settings.persistenceNote')}</p>
      </section>

      <BackupRestore onRestored={handleRestored} />
    </div>
  );
}

export default Settings;
