import { useState } from 'react';
import {
  act,
  render,
  renderHook,
  screen,
  fireEvent,
  waitFor,
  within,
} from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, test, expect, vi, afterEach } from 'vitest';
import { DEFAULT_RULES } from '@game-of-life/core';
import { AccountBoardError, type AccountBoardRecord } from '@game-of-life/api';
import { IdentityContext } from '../../identity/useIdentity';
import * as api from '../../identity/boards';
import { useAccountBoards } from './useAccountBoards';
import { AccountBoardsPanel } from './AccountBoardsPanel';
import i18n from '../../../i18n/config';

const record: AccountBoardRecord = {
  id: '00000000-0000-4000-8000-000000000001',
  title: 'Private colors',
  revision: 1,
  updatedAt: new Date().toISOString(),
  grid: { '-3,1': '#abcdef' },
  rules: DEFAULT_RULES,
  rulesLocked: false,
};
const snapshot = { grid: { '0,0': '#123456' }, rules: DEFAULT_RULES, rulesLocked: true };
const apply = vi.fn();
const identity = {
  status: 'authenticated' as const,
  session: { authenticated: true, app: 'a', csrf: 'csrf', userId: 'one' },
  pending: false,
  failed: false,
  refresh: async (): Promise<void> => {},
  start: async (): Promise<void> => {},
  warning: false,
  continuing: false,
  staySignedIn: async (): Promise<void> => {},
};
function Harness({
  owner = 'one',
  status = 'authenticated',
  csrf = 'csrf',
}: {
  owner?: string;
  status?: 'authenticated' | 'anonymous' | 'disabled' | 'unavailable';
  csrf?: string;
}): React.JSX.Element {
  const [grid, setGrid] = useState<AccountBoardRecord['grid']>(snapshot.grid);
  return (
    <MemoryRouter>
      <IdentityContext.Provider
        value={{
          ...identity,
          status,
          session: {
            ...identity.session,
            authenticated: status === 'authenticated',
            userId: owner,
            csrf,
          },
        }}
      >
        <Panel
          grid={grid}
          onApply={(value) => {
            apply(value);
            setGrid(value.grid);
          }}
        />
        <output aria-label="Edited grid">{JSON.stringify(grid)}</output>
      </IdentityContext.Provider>
    </MemoryRouter>
  );
}
function Panel({
  grid,
  onApply,
}: {
  grid: AccountBoardRecord['grid'];
  onApply: (value: AccountBoardRecord) => void;
}): React.JSX.Element {
  const storage = useAccountBoards();
  return (
    <AccountBoardsPanel
      storage={storage}
      snapshot={() => ({ ...snapshot, grid })}
      onLoad={(id) => storage.load(id, onApply)}
    />
  );
}
afterEach(() => {
  vi.restoreAllMocks();
  apply.mockClear();
  localStorage.clear();
});
async function listAndLoad(): Promise<void> {
  fireEvent.click(screen.getByRole('button', { name: 'List account boards' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Load Private colors' }));
  expect(apply).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Replace editor with account board' }));
  await waitFor(() => expect(apply).toHaveBeenCalledTimes(1));
}
describe('Explicit separate account destinations', () => {
  test('keeps captured partial imports through an outage and requires confirmation after exact-session recovery', async () => {
    localStorage.setItem(
      'gol.storage.savedBoards',
      JSON.stringify([
        {
          boardId: 'captured-local',
          title: 'Captured local',
          hash: btoa('{"0,0":"#123456"}'),
          updatedAt: 1,
        },
      ]),
    );
    const importer = vi
      .spyOn(api, 'importAccountBoard')
      .mockRejectedValueOnce(new AccountBoardError('unavailable'))
      .mockResolvedValue(record);
    const { rerender } = render(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: 'Choose browser boards' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Captured local' }));
    fireEvent.click(screen.getByRole('button', { name: 'Review selected copies / retry' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm copy to this account' }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Review selected copies / retry' })).toBeEnabled(),
    );
    expect(importer).toHaveBeenCalledTimes(1);
    const captured = importer.mock.calls[0];
    rerender(<Harness status="unavailable" />);
    expect(screen.queryByRole('button', { name: 'Choose browser boards' })).toBeNull();
    localStorage.setItem(
      'gol.storage.savedBoards',
      JSON.stringify([
        {
          boardId: 'captured-local',
          title: 'Edited during outage',
          hash: btoa('{"3,4":"#abcdef"}'),
          updatedAt: 2,
        },
      ]),
    );
    rerender(<Harness />);
    expect(screen.getByRole('checkbox', { name: 'Captured local' })).toBeChecked();
    expect(screen.queryByRole('checkbox', { name: 'Edited during outage' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Confirm copy to this account' })).toBeNull();
    expect(importer).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Review selected copies / retry' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm copy to this account' }));
    await waitFor(() => expect(importer).toHaveBeenCalledTimes(2));
    expect(importer.mock.calls[1][1]).toStrictEqual(captured[1]);
    expect(importer.mock.calls[1][2]).toBe(captured[2]);
    expect(screen.getByLabelText('Edited grid')).toHaveTextContent(JSON.stringify(snapshot.grid));
  });
  test('withdraws destructive confirmation after a new session for the same account', async () => {
    vi.spyOn(api, 'listAccountBoards').mockResolvedValue([record]);
    const remove = vi.spyOn(api, 'deleteAccountBoard').mockResolvedValue();
    const { rerender } = render(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: 'List account boards' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Delete Private colors' }));
    expect(screen.getByRole('button', { name: 'Confirm account board deletion' })).toBeVisible();
    rerender(<Harness csrf="new-session" />);
    expect(screen.queryByRole('button', { name: 'Confirm account board deletion' })).toBeNull();
    expect(remove).not.toHaveBeenCalled();
  });
  test('does not claim success after an unconfirmed delete or clear the edited snapshot', async () => {
    vi.spyOn(api, 'listAccountBoards').mockResolvedValue([record]);
    vi.spyOn(api, 'loadAccountBoard').mockResolvedValue(record);
    vi.spyOn(api, 'deleteAccountBoard').mockRejectedValue(new AccountBoardError('unavailable'));
    render(<Harness />);
    await listAndLoad();
    fireEvent.click(screen.getByRole('button', { name: 'Delete Private colors' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm account board deletion' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Deletion could not be confirmed');
    expect(screen.getByLabelText('Edited grid')).toHaveTextContent('abcdef');
    expect(screen.getByRole('button', { name: 'List account boards' })).toBeEnabled();
  });
  test('confirms exact deletion, allows cancel, and detaches the deleted destination without clearing the editor', async () => {
    vi.spyOn(api, 'listAccountBoards').mockResolvedValue([record]);
    vi.spyOn(api, 'loadAccountBoard').mockResolvedValue(record);
    const remove = vi.spyOn(api, 'deleteAccountBoard').mockResolvedValue();
    render(<Harness />);
    await listAndLoad();
    fireEvent.click(screen.getByRole('button', { name: 'Delete Private colors' }));
    expect(
      screen.getByText('Private colors', { selector: 'li > bdi[translate="no"]' }),
    ).toBeVisible();
    const warning = screen.getByRole('group', { name: 'Confirm account board deletion' });
    expect(warning).toHaveTextContent(/Delete "Private colors" \(revision 1\) from account one/);
    expect(
      within(warning).getByText('Private colors', { selector: 'bdi[translate="no"]' }),
    ).toBeVisible();
    expect(within(warning).getByText('one', { selector: 'bdi[translate="no"]' })).toBeVisible();
    expect(remove).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('button', { name: 'Confirm account board deletion' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Delete Private colors' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm account board deletion' }));
    await screen.findByText('Account board deleted. Your editor and browser originals were kept.');
    expect(remove).toHaveBeenCalledWith(
      'one',
      expect.objectContaining({ id: record.id, revision: 1 }),
      expect.any(AbortSignal),
      'csrf',
    );
    expect(screen.queryByRole('button', { name: /Save again/ })).toBeNull();
    expect(screen.getByLabelText('Edited grid')).toHaveTextContent('abcdef');
    expect(
      within(screen.getByRole('heading', { name: record.title })).getByText(record.title, {
        selector: 'bdi[translate="no"]',
      }),
    ).toBeVisible();
  });
  test('leaves a newer remote revision and editor intact when deletion conflicts', async () => {
    vi.spyOn(api, 'listAccountBoards').mockResolvedValue([record]);
    vi.spyOn(api, 'loadAccountBoard').mockResolvedValue(record);
    vi.spyOn(api, 'deleteAccountBoard').mockRejectedValue(
      new AccountBoardError('revision_conflict'),
    );
    render(<Harness />);
    await listAndLoad();
    fireEvent.click(screen.getByRole('button', { name: 'Delete Private colors' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm account board deletion' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Another save changed');
    expect(screen.getByLabelText('Edited grid')).toHaveTextContent('abcdef');
    expect(screen.getByRole('button', { name: 'Save again (revision 1)' })).toBeVisible();
  });
  test('does not read server boards automatically, asks before replacing, and preserves local sources', async () => {
    const list = vi.spyOn(api, 'listAccountBoards').mockResolvedValue([record]);
    vi.spyOn(api, 'loadAccountBoard').mockResolvedValue(record);
    localStorage.setItem('gol.storage.savedBoards', 'local-original');
    render(<Harness />);
    expect(list).not.toHaveBeenCalled();
    await listAndLoad();
    expect(screen.getByLabelText('Edited grid')).toHaveTextContent('abcdef');
    expect(localStorage.getItem('gol.storage.savedBoards')).toBe('local-original');
    expect(screen.getByRole('button', { name: 'Save again (revision 1)' })).toBeVisible();
  });
  test('keeps edited cells and revision on stale save and failed load; permits explicit save as new', async () => {
    vi.spyOn(api, 'listAccountBoards').mockResolvedValue([record]);
    const load = vi
      .spyOn(api, 'loadAccountBoard')
      .mockRejectedValue(new AccountBoardError('unavailable'));
    const save = vi.spyOn(api, 'saveAccountBoard').mockResolvedValue(record);
    render(<Harness />);
    fireEvent.change(screen.getByLabelText('Account board name'), {
      target: { value: record.title },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save new account board' }));
    await screen.findByRole('button', { name: 'Save again (revision 1)' });
    save.mockRejectedValueOnce(new AccountBoardError('revision_conflict'));
    fireEvent.click(screen.getByRole('button', { name: 'Save again (revision 1)' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Another save changed');
    expect(screen.getByLabelText('Edited grid')).toHaveTextContent('123456');
    fireEvent.click(screen.getByRole('button', { name: 'List account boards' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Load Private colors' }));
    fireEvent.click(screen.getByRole('button', { name: 'Replace editor with account board' }));
    await waitFor(() => expect(load).toHaveBeenCalledTimes(1));
    expect(await screen.findByRole('alert')).toHaveTextContent('unavailable');
    expect(apply).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Edited grid')).toHaveTextContent('123456');
  });
  test('clears account destinations, not the edited snapshot, after switching accounts or authority loss', async () => {
    vi.spyOn(api, 'listAccountBoards').mockResolvedValue([record]);
    vi.spyOn(api, 'loadAccountBoard').mockResolvedValue(record);
    const { rerender } = render(<Harness />);
    await listAndLoad();
    rerender(<Harness owner="two" />);
    await waitFor(() => expect(screen.queryByRole('button', { name: /Save again/ })).toBeNull());
    expect(screen.getByLabelText('Edited grid')).toHaveTextContent('abcdef');
    expect(screen.queryByRole('button', { name: 'Load Private colors' })).toBeNull();
    expect(screen.getByText(/destination is disconnected/)).toBeVisible();
    rerender(<Harness owner="two" status="unavailable" />);
    expect(screen.getByLabelText('Edited grid')).toHaveTextContent('abcdef');
    expect(screen.queryByRole('button', { name: 'Save new account board' })).toBeNull();
  });
  test.each([
    new AccountBoardError('unavailable'),
    new AccountBoardError('session_ended'),
    new AccountBoardError('session_changed'),
    new DOMException('Request timed out', 'TimeoutError'),
  ])('disconnects stale destinations after %s even when the same owner remains', async (error) => {
    vi.spyOn(api, 'listAccountBoards').mockResolvedValue([record]);
    vi.spyOn(api, 'loadAccountBoard').mockResolvedValue(record);
    const save = vi.spyOn(api, 'saveAccountBoard').mockRejectedValue(error);
    render(<Harness />);
    await listAndLoad();
    const name = screen.getByLabelText('Account board name');
    fireEvent.change(name, { target: { value: 'Unsaved name' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save again (revision 1)' }));
    expect(await screen.findByRole('alert')).toBeVisible();
    expect(save).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button', { name: /Save again/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Load Private colors' })).toBeNull();
    expect(screen.getByRole('button', { name: 'List account boards' })).toBeEnabled();
    expect(name).toHaveValue('Unsaved name');
    expect(screen.getByLabelText('Edited grid')).toHaveTextContent('abcdef');
  });
  test('only caches summary fields after saving a snapshot', async () => {
    vi.spyOn(api, 'listAccountBoards').mockResolvedValue([]);
    vi.spyOn(api, 'saveAccountBoard').mockResolvedValue(record);
    const { result } = renderHook(useAccountBoards, {
      wrapper: ({ children }) => (
        <IdentityContext.Provider value={identity}>{children}</IdentityContext.Provider>
      ),
    });
    await act(async () => result.current.list());
    act(() => result.current.setTitle(record.title));
    await act(async () => result.current.save(snapshot, false));
    const { id, title, revision, updatedAt } = record;
    expect(result.current.records).toStrictEqual([{ id, title, revision, updatedAt }]);
  });
  test('renders the Spanish account board controls without English fallback', async () => {
    const previous = i18n.language;
    try {
      await i18n.changeLanguage('es');
      render(<Harness />);
      expect(screen.getByRole('region', { name: 'Tableros de cuenta' })).toBeVisible();
      expect(screen.getByRole('button', { name: 'Listar tableros de cuenta' })).toBeVisible();
    } finally {
      await act(async () => {
        await i18n.changeLanguage(previous);
      });
    }
  });
  test('discards pending responses from an old account and remains inert in static mode', async () => {
    let finish: (records: AccountBoardRecord[]) => void = (): void => {};
    const list = vi.spyOn(api, 'listAccountBoards').mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    const { rerender } = render(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: 'List account boards' }));
    rerender(<Harness owner="two" />);
    finish([record]);
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'List account boards' })).not.toBeDisabled(),
    );
    expect(screen.queryByRole('button', { name: 'Load Private colors' })).toBeNull();
    rerender(<Harness status="disabled" />);
    expect(screen.queryByRole('region', { name: /Account boards/ })).toBeNull();
    expect(list).toHaveBeenCalledTimes(1);
  });
});
