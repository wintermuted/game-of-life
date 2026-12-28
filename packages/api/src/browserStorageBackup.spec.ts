import { DEFAULT_RULES } from '@game-of-life/core';
import {
  ensureSeededSocialData,
  getSavedBoards,
  parseBrowserStorageData,
  readBrowserStorageData,
  replaceBrowserStorageData,
  setBrowserStorageMode,
  setSavedTemplateNames,
  setStoredProfileUser,
  toggleFavoriteBoard,
  trackRecentBoard,
  upsertForkOrigin,
  upsertSavedBoard,
} from '@game-of-life/api';

/** Saves something under every key the app keeps in browser storage. */
function saveEverything(): void {
  setSavedTemplateNames({ abc: 'My glider' });
  upsertSavedBoard('abc', 'Glider', 'abc', 'Ships', 'Moves', 'public', ['fast'], DEFAULT_RULES);
  trackRecentBoard('abc', 'Glider');
  toggleFavoriteBoard('abc', 'Glider', 'Anika Shah');
  upsertForkOrigin('def', {
    parentHash: 'abc',
    parentTitle: 'Glider',
    parentSource: 'system',
    forkerName: 'Leo Martinez',
    forkedPatternTitle: 'Glider remix',
  });
  setStoredProfileUser({ name: 'Anika Shah' });
  ensureSeededSocialData([{ hash: 'abc', title: 'Glider', source: 'system' }]);
}

/** Returns every key in both storages with its value, parsed when it's JSON. */
function storedValues(): Record<string, unknown> {
  const values: Record<string, unknown> = {};
  for (const [name, storage] of [
    ['local', window.localStorage],
    ['session', window.sessionStorage],
  ] as const) {
    for (let index = 0; index < storage.length; index += 1) {
      const key = storage.key(index) ?? '';
      const raw = storage.getItem(key) ?? '';
      try {
        values[`${name}:${key}`] = JSON.parse(raw);
      } catch {
        values[`${name}:${key}`] = raw;
      }
    }
  }
  return values;
}

describe('browser storage backups', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  test.each(['local', 'session'] as const)(
    'gets back the same data after backing up, clearing and restoring in %s mode',
    (mode) => {
      setBrowserStorageMode(mode);
      saveEverything();
      const saved = storedValues();
      const file = JSON.stringify(readBrowserStorageData());

      window.localStorage.clear();
      window.sessionStorage.clear();
      const data = parseBrowserStorageData(JSON.parse(file));
      if (!data) throw new Error('The backup was refused.');
      replaceBrowserStorageData(data);

      expect(Object.keys(saved)).toHaveLength(8);
      expect(storedValues()).toStrictEqual(saved);
    },
  );

  test('backs up only the storage mode when nothing is saved', () => {
    expect(readBrowserStorageData()).toStrictEqual({ 'gol.storage.mode': 'local' });
  });

  test('leaves out records and fields the app cannot read, so the backup can be restored', () => {
    const kept = { hash: 'abc', title: 'Kept', updatedAt: 1 };
    window.localStorage.setItem(
      'gol.storage.savedBoards',
      JSON.stringify([
        kept,
        { hash: '', title: 'No grid', updatedAt: 2 },
        { title: 5 },
        { hash: 'def', title: 'Broken rules', updatedAt: 3, rules: { lifeLikeProfile: {} } },
      ]),
    );
    window.localStorage.setItem('gol.storage.recentBoards', 'not JSON');
    window.localStorage.setItem(
      'gol.storage.profileUser',
      JSON.stringify({ name: 'Ann', email: 7, password: 'secret' }),
    );

    const data = readBrowserStorageData();

    expect(data).toStrictEqual({
      'gol.storage.mode': 'local',
      'gol.storage.savedBoards': [kept, { hash: 'def', title: 'Broken rules', updatedAt: 3 }],
      'gol.storage.profileUser': { name: 'Ann' },
    });
    expect(parseBrowserStorageData(JSON.parse(JSON.stringify(data)))).toStrictEqual(data);
  });

  test('ignores keys and fields the app does not keep', () => {
    expect(
      parseBrowserStorageData({
        'gol.storage.mode': 'session',
        'gol.storage.recentBoards': [{ hash: 'abc', title: 'A', openedAt: 1, extra: true }],
        token: 'secret',
      }),
    ).toStrictEqual({
      'gol.storage.mode': 'session',
      'gol.storage.recentBoards': [{ hash: 'abc', title: 'A', openedAt: 1 }],
    });
  });

  const LOCAL = { 'gol.storage.mode': 'local' };
  const board = { hash: 'abc', title: 'A', updatedAt: 1 };
  const fork = {
    hash: 'def',
    parentHash: 'abc',
    parentTitle: 'A',
    parentSource: 'user',
    createdAt: 1,
  };

  test('accepts the records the refusals below change', () => {
    const data = {
      ...LOCAL,
      'gol.storage.savedBoards': [
        board,
        { ...board, hash: 'b', rules: DEFAULT_RULES },
        // A board saved before some rules existed, which take their defaults when it opens.
        { ...board, hash: 'c', rules: { birth3: { enabled: false }, survival2: null } },
        { ...board, hash: 'd', rules: { lifeLikeProfile: { birth: [3, 6], survival: [] } } },
      ],
      'gol.storage.forkOrigins': [fork],
    };
    expect(parseBrowserStorageData(data)).toStrictEqual(data);
  });

  /** Returns data with one saved board that has `rules`. */
  const withRules = (rules: unknown): unknown => ({
    ...LOCAL,
    'gol.storage.savedBoards': [{ ...board, rules }],
  });

  test.each([
    ['data that is not an object', []],
    ['no storage mode', {}],
    ['an unknown storage mode', { 'gol.storage.mode': 'cloud' }],
    ['boards that are not a list', { ...LOCAL, 'gol.storage.savedBoards': {} }],
    [
      'a board without a save time',
      { ...LOCAL, 'gol.storage.savedBoards': [{ hash: 'a', title: 'A' }] },
    ],
    [
      'a board with tags that are not text',
      { ...LOCAL, 'gol.storage.savedBoards': [{ ...board, tags: [1] }] },
    ],
    ['a board with rules that are not an object', withRules([])],
    ['a life-like profile without neighbor counts', withRules({ lifeLikeProfile: {} })],
    ['a neighbor count above 8', withRules({ lifeLikeProfile: { birth: [9], survival: [2, 3] } })],
    [
      'a neighbor count that is not a whole number',
      withRules({ lifeLikeProfile: { birth: [3], survival: ['2'] } }),
    ],
    ['a rule that is not an object', withRules({ birth3: true })],
    ['a rule turned on with text', withRules({ birth3: { enabled: 'yes' } })],
    [
      'a fork from an unknown source',
      { ...LOCAL, 'gol.storage.forkOrigins': [{ ...fork, parentSource: 'x' }] },
    ],
    ['a board name that is not text', { ...LOCAL, 'gol.storage.savedTemplateNames': { abc: 1 } }],
    ['a profile field that is not text', { ...LOCAL, 'gol.storage.profileUser': { name: 1 } }],
    ['a null value', { ...LOCAL, 'gol.storage.favoriteBoards': null }],
  ])('refuses %s', (_, value) => {
    expect(parseBrowserStorageData(value)).toBeNull();
  });

  test('replaces the data in both storages and the settings it is given', () => {
    window.localStorage.setItem('gol.storage.savedBoards', '[]');
    window.sessionStorage.setItem('gol.storage.recentBoards', '[]');
    window.localStorage.setItem('themeMode', 'dark');
    window.localStorage.setItem('i18nextLng', 'es');
    window.localStorage.setItem('another.app', 'kept');

    replaceBrowserStorageData(
      { 'gol.storage.mode': 'session', 'gol.storage.socialSeed.v1': '1' },
      { themeMode: 'light', i18nextLng: null },
    );

    expect(storedValues()).toStrictEqual({
      'local:gol.storage.mode': 'session',
      'local:themeMode': 'light',
      'local:another.app': 'kept',
      'session:gol.storage.socialSeed.v1': 1,
    });
  });

  test('puts everything back when a write fails', () => {
    saveEverything();
    window.localStorage.setItem('themeMode', 'dark');
    const saved = storedValues();
    const setItem = Storage.prototype.setItem;
    let writes = 0;
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (
      this: Storage,
      key: string,
      value: string,
    ) {
      writes += 1;
      if (writes === 3) throw new DOMException('Storage is full', 'QuotaExceededError');
      setItem.call(this, key, value);
    });

    expect(() =>
      replaceBrowserStorageData(
        { 'gol.storage.mode': 'session', 'gol.storage.savedBoards': [] },
        { themeMode: 'light' },
      ),
    ).toThrow('Storage is full');
    vi.restoreAllMocks();

    expect(storedValues()).toStrictEqual(saved);
    expect(getSavedBoards()).toHaveLength(1);
  });
});
