import {
  setBrowserStorageMode,
  setSavedTemplateNames,
  setStoredProfileUser,
  toggleFavoriteBoard,
  trackRecentBoard,
  upsertForkOrigin,
  upsertSavedBoard,
} from '@game-of-life/api';
import {
  backupFileName,
  createBackup,
  readBackup,
  restoreBackup,
  serializeBackup,
  type BackupReadResult,
} from './backup';

const NOW = new Date(2026, 11, 28, 9, 30);

/** Saves boards, a profile, a theme and a language, in the given storage mode. */
function saveEverything(mode: 'local' | 'session'): void {
  setBrowserStorageMode(mode);
  setSavedTemplateNames({ abc: 'My glider' });
  upsertSavedBoard('abc', 'Glider');
  trackRecentBoard('abc', 'Glider');
  toggleFavoriteBoard('abc', 'Glider');
  upsertForkOrigin('def', { parentHash: 'abc', parentTitle: 'Glider', parentSource: 'system' });
  setStoredProfileUser({ name: 'Anika Shah' });
  (mode === 'session' ? window.sessionStorage : window.localStorage).setItem(
    'gol.storage.socialSeed.v1',
    '1',
  );
  window.localStorage.setItem('themeMode', 'dark');
  window.localStorage.setItem('i18nextLng', 'es');
}

/** Returns a stored value parsed as JSON, or as it is if it isn't JSON. */
function parsed(value: string | null): unknown {
  try {
    return JSON.parse(value ?? 'null');
  } catch {
    return value;
  }
}

/** Returns every key in both storages with its raw value. */
function storedValues(): Record<string, string | null> {
  const values: Record<string, string | null> = {};
  for (const [name, storage] of [
    ['local', window.localStorage],
    ['session', window.sessionStorage],
  ] as const) {
    for (let index = 0; index < storage.length; index += 1) {
      const key = storage.key(index) ?? '';
      values[`${name}:${key}`] = storage.getItem(key);
    }
  }
  return values;
}

/** Returns a backup file's text with its top-level fields changed. */
function fileWith(fields: Record<string, unknown>): string {
  return JSON.stringify({ ...createBackup(NOW), ...fields });
}

describe('backups', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  test('names the file after the app and the local date', () => {
    expect(backupFileName(NOW)).toBe('game-of-life-backup-2026-12-28.json');
  });

  test('writes the shared backup format, with every key the app keeps', () => {
    saveEverything('local');

    const text = serializeBackup(createBackup(NOW));

    expect(text.endsWith('}\n')).toBe(true);
    const file = JSON.parse(text);
    expect(Object.keys(file)).toStrictEqual(['app', 'schemaVersion', 'exportedAt', 'data']);
    expect(file.app).toBe('game-of-life');
    expect(file.schemaVersion).toBe(1);
    expect(file.exportedAt).toBe(NOW.toISOString());
    expect(Object.keys(file.data).sort()).toStrictEqual([
      'gol.storage.favoriteBoards',
      'gol.storage.forkOrigins',
      'gol.storage.mode',
      'gol.storage.profileUser',
      'gol.storage.recentBoards',
      'gol.storage.savedBoards',
      'gol.storage.savedTemplateNames',
      'gol.storage.socialSeed.v1',
      'i18nextLng',
      'themeMode',
    ]);
  });

  test.each(['local', 'session'] as const)(
    'gets back the same data after backing up, clearing and restoring in %s mode',
    (mode) => {
      saveEverything(mode);
      const before = storedValues();
      const text = serializeBackup(createBackup(NOW));

      window.localStorage.clear();
      window.sessionStorage.clear();
      const result = readBackup(text);
      if (!result.ok) throw new Error(`The backup was refused: ${result.problem.reason}`);
      restoreBackup(result.backup);

      const after = storedValues();
      expect(Object.keys(after).sort()).toStrictEqual(Object.keys(before).sort());
      expect(Object.keys(after)).toHaveLength(10);
      for (const [key, value] of Object.entries(before)) {
        expect(parsed(after[key]), key).toStrictEqual(parsed(value));
      }
    },
  );

  test('removes the theme and language when the backup has none', () => {
    window.localStorage.setItem('themeMode', 'dark');
    window.localStorage.setItem('i18nextLng', 'es');
    const result = readBackup(
      JSON.stringify({
        app: 'game-of-life',
        schemaVersion: 1,
        exportedAt: NOW.toISOString(),
        data: { 'gol.storage.mode': 'local' },
      }),
    );
    if (!result.ok) throw new Error('The backup was refused.');

    restoreBackup(result.backup);

    expect(storedValues()).toStrictEqual({ 'local:gol.storage.mode': 'local' });
  });

  test.each<[string, string, BackupReadResult]>([
    ['text that is not JSON', 'not JSON', { ok: false, problem: { reason: 'malformed' } }],
    ['JSON that is not a backup', '[1, 2]', { ok: false, problem: { reason: 'malformed' } }],
    [
      'another app',
      fileWith({ app: 'sub-killer' }),
      { ok: false, problem: { reason: 'otherApp', app: 'sub-killer' } },
    ],
    [
      'a newer schema',
      fileWith({ schemaVersion: 2 }),
      { ok: false, problem: { reason: 'newerSchema', schemaVersion: 2 } },
    ],
    ['no app', fileWith({ app: undefined }), { ok: false, problem: { reason: 'malformed' } }],
    [
      'a schema that is not a whole number',
      fileWith({ schemaVersion: 1.5 }),
      { ok: false, problem: { reason: 'malformed' } },
    ],
    [
      'a date that is not a date',
      fileWith({ exportedAt: 'soon' }),
      { ok: false, problem: { reason: 'malformed' } },
    ],
    [
      'an unknown theme',
      fileWith({ data: { 'gol.storage.mode': 'local', themeMode: 'blue' } }),
      { ok: false, problem: { reason: 'malformed' } },
    ],
    [
      'boards of the wrong type',
      fileWith({ data: { 'gol.storage.mode': 'local', 'gol.storage.savedBoards': [{}] } }),
      { ok: false, problem: { reason: 'malformed' } },
    ],
  ])('refuses %s without changing stored data', (_, text, expected) => {
    saveEverything('local');
    const before = storedValues();

    expect(readBackup(text)).toStrictEqual(expected);
    expect(storedValues()).toStrictEqual(before);
  });
});
