import {
  parseBrowserStorageData,
  readBrowserStorageData,
  replaceBrowserStorageData,
  type BrowserStorageData,
} from '@game-of-life/api';
import { LANGUAGE_STORAGE_KEY } from '@game-of-life/i18n';
import type { ThemeMode } from '@game-of-life/ui';
import { THEME_STORAGE_KEY, readSavedThemeMode, reloadThemeMode } from './themeStorage';

/** The app name every game-of-life backup carries, which is the repository's name. */
export const BACKUP_APP = 'game-of-life';

/** The backup format this version writes, and the newest one it reads. */
export const BACKUP_SCHEMA_VERSION = 1;

/** The largest file, in bytes, that's read as a backup. Larger files are refused as malformed. */
export const MAX_BACKUP_BYTES = 10 * 1024 * 1024;

/** Everything a backup restores: the browser data, the theme and the language. */
export interface BackupData extends BrowserStorageData {
  /** The theme mode. Left out when none is saved. */
  themeMode?: ThemeMode;
  /** The chosen language's code, such as `es`. Left out when none is saved. */
  i18nextLng?: string;
}

/** A backup of everything the app keeps in a browser, in the format every wintermuted app shares. */
export interface Backup {
  /** The app the backup is from: {@link BACKUP_APP}. */
  app: string;
  /** The backup format's version, a whole number from 1. */
  schemaVersion: number;
  /** When the backup was made, as an ISO 8601 date and time. */
  exportedAt: string;
  /** The backed-up data, keyed by the storage key each value is kept under. */
  data: BackupData;
}

/** Why a file can't be restored. */
export type BackupProblem =
  | {
      /** The file isn't JSON, isn't a backup, or holds data of the wrong type. */
      reason: 'malformed';
    }
  | {
      /** The file is another app's backup. */
      reason: 'otherApp';
      /** The other app's name, as the file gives it. */
      app: string;
    }
  | {
      /** The file uses a newer backup format than this version reads. */
      reason: 'newerSchema';
      /** The file's format version. */
      schemaVersion: number;
    };

/** The backup in a file, or why it can't be restored. */
export type BackupReadResult =
  | {
      /** Whether the file can be restored. */
      ok: true;
      /** The backup the file holds. */
      backup: Backup;
    }
  | {
      /** Whether the file can be restored. */
      ok: false;
      /** Why it can't be. */
      problem: BackupProblem;
    };

/** A file that can't be restored because it isn't a backup this app can read. */
const MALFORMED: BackupReadResult = { ok: false, problem: { reason: 'malformed' } };

/** Matches a language code such as `es` or `en-XA`. */
const LANGUAGE_CODE = /^[A-Za-z]{2,3}(-[A-Za-z0-9]{1,8})*$/;

/** Returns whether a value is a JSON object, not an array or `null`. */
function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Returns whether a value is a language code such as `es`. */
function isLanguageCode(value: unknown): value is string {
  return typeof value === 'string' && LANGUAGE_CODE.test(value);
}

/** Returns whether a value is a theme mode, `light` or `dark`. */
function isThemeMode(value: unknown): value is ThemeMode {
  return value === 'light' || value === 'dark';
}

/** Returns the language saved in `localStorage`, or `undefined` if none is saved or storage is blocked. */
function readSavedLanguage(): string | undefined {
  try {
    const saved = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
    return isLanguageCode(saved) ? saved : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Returns a backup of everything the app keeps in this browser: the data in the active storage mode,
 * the storage mode, the theme and the language.
 *
 * @param now - When the backup is made.
 */
export function createBackup(now: Date): Backup {
  const themeMode = readSavedThemeMode();
  const language = readSavedLanguage();
  return {
    app: BACKUP_APP,
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: now.toISOString(),
    data: {
      ...readBrowserStorageData(),
      ...(themeMode ? { themeMode } : {}),
      ...(language ? { i18nextLng: language } : {}),
    },
  };
}

/**
 * Returns the name of a backup file made at a time, such as `game-of-life-backup-2026-12-28.json`,
 * with the local date.
 */
export function backupFileName(now: Date): string {
  const twoDigits = (value: number): string => String(value).padStart(2, '0');
  const date = `${now.getFullYear()}-${twoDigits(now.getMonth() + 1)}-${twoDigits(now.getDate())}`;
  return `${BACKUP_APP}-backup-${date}.json`;
}

/** Returns a backup as the text of its file: indented JSON that ends with a newline. */
export function serializeBackup(backup: Backup): string {
  return `${JSON.stringify(backup, null, 2)}\n`;
}

/** Returns the data in a backup file, or `null` if any of it has the wrong type. */
function parseBackupData(value: unknown): BackupData | null {
  const data = parseBrowserStorageData(value);
  if (!data || !isObject(value)) return null;
  const themeMode = value[THEME_STORAGE_KEY];
  const language = value[LANGUAGE_STORAGE_KEY];
  if (themeMode !== undefined && !isThemeMode(themeMode)) return null;
  if (language !== undefined && !isLanguageCode(language)) return null;
  return {
    ...data,
    ...(themeMode === undefined ? {} : { themeMode }),
    ...(language === undefined ? {} : { i18nextLng: language }),
  };
}

/**
 * Reads a backup file's text, checking its app, format version and data.
 *
 * @param text - The file's text.
 * @returns The backup, or why the file can't be restored: another app's backup, a newer format, or
 * anything else that isn't a backup this app can read.
 */
export function readBackup(text: string): BackupReadResult {
  let file: unknown;
  try {
    file = JSON.parse(text);
  } catch {
    return MALFORMED;
  }
  if (!isObject(file) || typeof file.app !== 'string' || file.app.trim() === '') return MALFORMED;
  if (file.app !== BACKUP_APP) return { ok: false, problem: { reason: 'otherApp', app: file.app } };

  const { schemaVersion, exportedAt } = file;
  if (typeof schemaVersion !== 'number' || !Number.isInteger(schemaVersion) || schemaVersion < 1) {
    return MALFORMED;
  }
  if (schemaVersion > BACKUP_SCHEMA_VERSION) {
    return { ok: false, problem: { reason: 'newerSchema', schemaVersion } };
  }
  if (typeof exportedAt !== 'string' || Number.isNaN(Date.parse(exportedAt))) return MALFORMED;

  const data = parseBackupData(file.data);
  if (!data) return MALFORMED;
  return { ok: true, backup: { app: BACKUP_APP, schemaVersion, exportedAt, data } };
}

/**
 * Replaces everything the app keeps in this browser with a backup's data, and applies its theme.
 *
 * Removes what the backup doesn't have, in both local and session storage. Doesn't switch the
 * language on screen; the caller does that.
 *
 * @throws `Error` if browser storage is unavailable or a write fails, such as one over the storage
 * quota. Nothing is changed then.
 */
export function restoreBackup(backup: Backup): void {
  const { themeMode, i18nextLng, ...data } = backup.data;
  replaceBrowserStorageData(data, {
    [THEME_STORAGE_KEY]: themeMode ?? null,
    [LANGUAGE_STORAGE_KEY]: i18nextLng ?? null,
  });
  reloadThemeMode();
}
