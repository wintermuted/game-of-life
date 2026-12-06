import { useState } from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, test, expect, vi, afterEach } from 'vitest';
import { DEFAULT_RULES } from '@game-of-life/core';
import { AccountBoardError, type AccountBoardRecord } from '@game-of-life/api';
import { IdentityContext } from '../../identity/useIdentity';
import * as api from '../../identity/boards';
import { useAccountBoards } from './useAccountBoards';
import { AccountBoardsPanel } from './AccountBoardsPanel';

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
function Harness({
  owner = 'one',
  status = 'authenticated',
}: {
  owner?: string;
  status?: 'authenticated' | 'anonymous' | 'disabled' | 'unavailable';
}): React.JSX.Element {
  const [grid, setGrid] = useState<AccountBoardRecord['grid']>(snapshot.grid);
  return (
    <MemoryRouter>
      <IdentityContext.Provider
        value={{
          status,
          session: {
            authenticated: status === 'authenticated',
            app: 'a',
            csrf: 'csrf',
            userId: owner,
          },
          pending: false,
          failed: false,
          refresh: async (): Promise<void> => {},
          start: async (): Promise<void> => {},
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
