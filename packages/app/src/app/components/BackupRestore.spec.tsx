import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { upsertSavedBoard } from '@game-of-life/api';
import i18n from '../../i18n/config';
import { ThemeProviderWrapper } from '../ThemeContext';
import Settings from './Settings';

const BACKUP = {
  app: 'game-of-life',
  schemaVersion: 1,
  exportedAt: '2026-12-20T12:00:00.000Z',
  data: {
    'gol.storage.mode': 'session',
    'gol.storage.savedBoards': [
      { hash: 'abc', title: 'Glider', updatedAt: 1 },
      { hash: 'def', title: 'Blinker', updatedAt: 2 },
    ],
    'gol.storage.recentBoards': [{ hash: 'abc', title: 'Glider', openedAt: 3 }],
    themeMode: 'dark',
    i18nextLng: 'es',
  },
};

/** Shows the Settings page inside the theme provider, as the app does. */
function renderSettings(): void {
  render(
    <ThemeProviderWrapper>
      <Settings />
    </ThemeProviderWrapper>,
  );
}

/** Returns the Back up and restore section. */
function backupSection(): HTMLElement {
  return screen.getByRole('region', { name: 'Back up and restore' });
}

/** Chooses a file with the given text in the restore file picker. */
async function chooseFile(text: string): Promise<void> {
  const file = new File([text], 'backup.json', { type: 'application/json' });
  await act(async () => {
    fireEvent.change(screen.getByLabelText('Backup file to restore'), {
      target: { files: [file] },
    });
  });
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

afterEach(async () => {
  vi.restoreAllMocks();
  await act(() => i18n.changeLanguage('en'));
  localStorage.clear();
  sessionStorage.clear();
  document.documentElement.removeAttribute('data-theme');
});

describe('Settings backup and restore', () => {
  test('downloads a dated backup file without any network request', async () => {
    upsertSavedBoard('abc', 'Glider');
    const created: Blob[] = [];
    URL.createObjectURL = vi.fn((blob: Blob | MediaSource) => {
      created.push(blob as Blob);
      return 'blob:backup';
    });
    URL.revokeObjectURL = vi.fn();
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    let downloadName = '';
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      downloadName = this.download;
    });
    renderSettings();

    fireEvent.click(screen.getByRole('button', { name: 'Back up all data' }));

    expect(downloadName).toMatch(/^game-of-life-backup-\d{4}-\d{2}-\d{2}\.json$/);
    const file = JSON.parse(await created[0].text());
    expect(file.app).toBe('game-of-life');
    expect(file.data['gol.storage.savedBoards']).toHaveLength(1);
    expect(fetchSpy).not.toHaveBeenCalled();
    const status = within(backupSection()).getByRole('status');
    expect(status).toHaveTextContent(`Backup downloaded as ${downloadName}`);
    expect(status.querySelector('bdi[translate="no"]')).toHaveTextContent(downloadName);
  });

  test('says what a backup holds and replaces the data, theme and language only when asked', async () => {
    upsertSavedBoard('xyz', 'Old board');
    renderSettings();

    await chooseFile(JSON.stringify(BACKUP));

    const review = within(backupSection()).getByRole('group', { name: 'Restore this backup?' });
    expect(review).toHaveTextContent('This backup is from December 20, 2026');
    expect(review).toHaveTextContent('2 saved boards');
    expect(review).toHaveTextContent('1 recent board');
    expect(review).toHaveTextContent('0 favorites');
    expect(within(review).getByRole('button', { name: 'Cancel' })).toHaveFocus();
    expect(localStorage.getItem('gol.storage.savedBoards')).toContain('Old board');

    await act(async () => {
      fireEvent.click(within(review).getByRole('button', { name: 'Replace my data' }));
    });

    expect(screen.queryByRole('group', { name: 'Restore this backup?' })).not.toBeInTheDocument();
    expect(localStorage.getItem('gol.storage.savedBoards')).toBeNull();
    expect(JSON.parse(sessionStorage.getItem('gol.storage.savedBoards') ?? '[]')).toHaveLength(2);
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
    expect(i18n.language).toBe('es');
    expect(screen.getByRole('radio', { name: /Almacenamiento de sesión/ })).toBeChecked();
    const section = screen.getByRole('region', { name: 'Copia de seguridad y restauración' });
    expect(within(section).getByRole('status')).toHaveTextContent('Copia restaurada');
    expect(screen.getByRole('button', { name: 'Restaurar una copia' })).toHaveFocus();
  });

  test('changes nothing when the restore is canceled', async () => {
    upsertSavedBoard('xyz', 'Old board');
    const before = storedValues();
    renderSettings();
    await chooseFile(JSON.stringify(BACKUP));

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(storedValues()).toStrictEqual(before);
    expect(within(backupSection()).getByRole('status')).toHaveTextContent(
      'Restore canceled. Nothing was changed.',
    );
    expect(screen.getByRole('button', { name: 'Restore from backup' })).toHaveFocus();
  });

  test.each([
    ['a file that is not a backup', 'not JSON', 'This file is not a Game of Life backup'],
    [
      'a newer format',
      JSON.stringify({ ...BACKUP, schemaVersion: 2 }),
      'This backup uses a newer format',
    ],
  ])('refuses %s and changes nothing', async (_, text, message) => {
    upsertSavedBoard('xyz', 'Old board');
    const before = storedValues();
    renderSettings();

    await chooseFile(text);

    expect(within(backupSection()).getByRole('alert')).toHaveTextContent(message);
    expect(screen.queryByRole('group', { name: 'Restore this backup?' })).not.toBeInTheDocument();
    expect(storedValues()).toStrictEqual(before);
  });

  test("refuses another app's backup, naming the app as it is written", async () => {
    upsertSavedBoard('xyz', 'Old board');
    const before = storedValues();
    renderSettings();

    await chooseFile(JSON.stringify({ ...BACKUP, app: 'sub-killer' }));

    const alert = within(backupSection()).getByRole('alert');
    expect(alert).toHaveTextContent(
      'This file is a backup from sub-killer, not Game of Life. Nothing was changed.',
    );
    expect(alert.querySelector('bdi[translate="no"]')).toHaveTextContent('sub-killer');
    expect(storedValues()).toStrictEqual(before);
  });

  test('keeps the stored data when the browser cannot save the backup', async () => {
    upsertSavedBoard('xyz', 'Old board');
    const before = storedValues();
    renderSettings();
    await chooseFile(JSON.stringify(BACKUP));
    const setItem = Storage.prototype.setItem;
    let failed = false;
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (
      this: Storage,
      key: string,
      value: string,
    ) {
      if (key === 'gol.storage.savedBoards' && !failed) {
        failed = true;
        throw new DOMException('Full', 'QuotaExceededError');
      }
      setItem.call(this, key, value);
    });

    fireEvent.click(screen.getByRole('button', { name: 'Replace my data' }));

    expect(within(backupSection()).getByRole('alert')).toHaveTextContent(
      'The backup could not be restored, so nothing was changed.',
    );
    vi.restoreAllMocks();
    expect(storedValues()).toStrictEqual(before);
    expect(i18n.language).toBe('en');
  });
});
