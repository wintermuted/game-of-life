import { useEffect, useId, useRef, useState, type ChangeEvent, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { useFormatters } from '@game-of-life/i18n';
import {
  MAX_BACKUP_BYTES,
  backupFileName,
  createBackup,
  readBackup,
  restoreBackup,
  serializeBackup,
  type Backup,
  type BackupProblem,
} from '../backup';
import { MessageText } from '../../i18n/MessageText';
import type { Message } from '../../i18n/message';

/** Props for {@link BackupRestore}. */
interface BackupRestoreProps {
  /** Called after a restore replaced the stored data, so the page can show the new data. */
  onRestored: () => void;
}

/** A message for the status line, numbered so that repeating an action announces it again. */
interface BackupStatus {
  /** The text that says what happened. */
  message: Message;
  /** The number of messages so far, which starts at 1. */
  id: number;
}

/** Returns the message that says why a file can't be restored. */
function problemMessage(problem: BackupProblem): Message {
  switch (problem.reason) {
    case 'otherApp':
      return { key: 'settings.backup.problems.otherApp', values: { app: problem.app } };
    case 'newerSchema':
      return { key: 'settings.backup.problems.newerSchema' };
    default:
      return { key: 'settings.backup.problems.malformed' };
  }
}

/** Starts downloading text as a JSON file. Nothing leaves the browser. */
function downloadJSON(text: string, fileName: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

/** Returns a file's text, or an empty string if it's too large to be a backup or can't be read. */
async function readFileText(file: File): Promise<string> {
  if (file.size > MAX_BACKUP_BYTES) return '';
  try {
    return await file.text();
  } catch {
    return '';
  }
}

/**
 * Lets the user download a backup of everything the app keeps in this browser, and restore a backup
 * after seeing what it holds and confirming. A file that isn't a backup, comes from another app or
 * uses a newer format is refused with a message, and nothing changes.
 */
export function BackupRestore({ onRestored }: BackupRestoreProps): ReactElement {
  const { t, i18n } = useTranslation();
  const { formatDate } = useFormatters();
  const titleId = useId();
  const reviewTitleId = useId();
  const fileInput = useRef<HTMLInputElement>(null);
  const restoreButton = useRef<HTMLButtonElement>(null);
  const cancelButton = useRef<HTMLButtonElement>(null);
  const [pending, setPending] = useState<Backup | null>(null);
  const [problem, setProblem] = useState<Message | null>(null);
  const [status, setStatus] = useState<BackupStatus | null>(null);

  useEffect(() => {
    if (pending) cancelButton.current?.focus();
  }, [pending]);

  function announce(message: Message): void {
    setProblem(null);
    setStatus((previous) => ({ message, id: (previous?.id ?? 0) + 1 }));
  }

  function refuse(message: Message): void {
    setStatus(null);
    setProblem(message);
  }

  function handleBackUp(): void {
    const now = new Date();
    const fileName = backupFileName(now);
    downloadJSON(serializeBackup(createBackup(now)), fileName);
    announce({ key: 'settings.backup.downloaded', values: { file: fileName } });
  }

  async function handleFileChosen(event: ChangeEvent<HTMLInputElement>): Promise<void> {
    const input = event.currentTarget;
    const file = input.files?.[0];
    // Cleared so that choosing the same file again reads it again.
    input.value = '';
    if (!file) return;
    setPending(null);
    const result = readBackup(await readFileText(file));
    if (result.ok) {
      setProblem(null);
      setStatus(null);
      setPending(result.backup);
    } else {
      refuse(problemMessage(result.problem));
    }
  }

  function handleReplace(): void {
    if (!pending) return;
    try {
      restoreBackup(pending);
    } catch {
      setPending(null);
      refuse({ key: 'settings.backup.problems.restoreFailed' });
      restoreButton.current?.focus();
      return;
    }
    const language = pending.data.i18nextLng;
    setPending(null);
    onRestored();
    announce({ key: 'settings.backup.restored' });
    restoreButton.current?.focus();
    if (language) void i18n.changeLanguage(language);
  }

  function handleCancel(): void {
    setPending(null);
    announce({ key: 'settings.backup.canceled' });
    restoreButton.current?.focus();
  }

  const data = pending?.data;

  return (
    <section className="card card-body profile-card" aria-labelledby={titleId}>
      <h2 id={titleId} className="settings-section-title">
        {t('settings.backup.title')}
      </h2>
      <p className="profile-persistence-note">{t('settings.backup.description')}</p>

      <div className="settings-actions-row settings-backup-actions">
        <button className="btn btn-sm btn-primary" type="button" onClick={handleBackUp}>
          {t('settings.backup.backUp')}
        </button>
        <button
          ref={restoreButton}
          className="btn btn-sm btn-secondary-neutral"
          type="button"
          onClick={() => fileInput.current?.click()}
        >
          {t('settings.backup.restore')}
        </button>
        <input
          ref={fileInput}
          type="file"
          accept=".json,application/json"
          hidden
          tabIndex={-1}
          aria-label={t('settings.backup.chooseFile')}
          onChange={(event) => void handleFileChosen(event)}
        />
      </div>

      {/* Both are always rendered, so screen readers announce their text when it changes. */}
      <p className="settings-status-line" role="status">
        {status ? (
          <span key={status.id}>
            <MessageText message={status.message} />
          </span>
        ) : null}
      </p>
      <div className="settings-backup-alert" role="alert">
        {problem ? (
          <p className="wm-alert wm-alert-danger settings-backup-problem">
            <MessageText message={problem} />
          </p>
        ) : null}
      </div>

      {pending && data ? (
        <div
          className="wm-alert wm-alert-warning settings-backup-review"
          role="group"
          aria-labelledby={reviewTitleId}
        >
          <h3 id={reviewTitleId} className="settings-summary-title">
            {t('settings.backup.reviewTitle')}
          </h3>
          <p>
            {t('settings.backup.reviewDate', {
              date: formatDate(new Date(pending.exportedAt), {
                dateStyle: 'long',
                timeStyle: 'short',
              }),
            })}
          </p>
          <ul className="settings-backup-contents">
            <li>
              {t('settings.backup.savedBoards', {
                count: data['gol.storage.savedBoards']?.length ?? 0,
              })}
            </li>
            <li>
              {t('settings.backup.recentBoards', {
                count: data['gol.storage.recentBoards']?.length ?? 0,
              })}
            </li>
            <li>
              {t('settings.backup.favoriteBoards', {
                count: data['gol.storage.favoriteBoards']?.length ?? 0,
              })}
            </li>
            <li>
              {t('settings.backup.forkOrigins', {
                count: data['gol.storage.forkOrigins']?.length ?? 0,
              })}
            </li>
            <li>
              {t('settings.backup.boardNames', {
                count: Object.keys(data['gol.storage.savedTemplateNames'] ?? {}).length,
              })}
            </li>
            <li>{t('settings.backup.preferences')}</li>
          </ul>
          <p>{t('settings.backup.reviewWarning')}</p>
          <div className="settings-actions-row">
            <button className="btn btn-sm btn-danger" type="button" onClick={handleReplace}>
              {t('settings.backup.replace')}
            </button>
            <button
              ref={cancelButton}
              className="btn btn-sm btn-secondary-neutral"
              type="button"
              onClick={handleCancel}
            >
              {t('settings.backup.cancel')}
            </button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
