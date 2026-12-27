import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { describe, test, expect, vi, afterEach } from 'vitest';
import type { AccountBoardSummary } from '@game-of-life/api';
import { IdentityContext } from '../identity/useIdentity';
import * as api from '../identity/boards';
import MyBoards from './MyBoards';
import '../../i18n/config';

const board: AccountBoardSummary = {
  id: '00000000-0000-4000-8000-000000000001',
  title: 'Private colors',
  revision: 2,
  updatedAt: '2026-12-15T22:28:49.492Z',
};
const start = vi.fn(async (): Promise<void> => {});
function identity(status: 'authenticated' | 'anonymous') {
  return {
    status,
    session: { authenticated: status === 'authenticated', app: 'a', csrf: 'csrf', userId: 'one' },
    pending: false,
    failed: false,
    refresh: async (): Promise<void> => {},
    start,
    warning: false,
    continuing: false,
    staySignedIn: async (): Promise<void> => {},
  };
}
function PlayRoute(): React.JSX.Element {
  const location = useLocation();
  return (
    <output aria-label="Play route">{JSON.stringify([location.search, location.state])}</output>
  );
}
function renderPage(status: 'authenticated' | 'anonymous'): void {
  render(
    <MemoryRouter initialEntries={['/account/boards']}>
      <IdentityContext.Provider value={identity(status)}>
        <Routes>
          <Route path="/account/boards" element={<MyBoards />} />
          <Route path="/play" element={<PlayRoute />} />
        </Routes>
      </IdentityContext.Provider>
    </MemoryRouter>,
  );
}
afterEach(() => {
  vi.restoreAllMocks();
  start.mockClear();
  localStorage.clear();
});

describe('My boards', () => {
  test('lists account boards automatically and opens one in Play without putting its ID in the URL', async () => {
    const list = vi.spyOn(api, 'listAccountBoards').mockResolvedValue([board]);
    renderPage('authenticated');
    expect(
      await screen.findByText('Private colors', { selector: 'td bdi[translate="no"]' }),
    ).toBeVisible();
    expect(list).toHaveBeenCalledTimes(1);
    expect(list.mock.calls[0][0]).toBe('one');
    expect(screen.getByText('Revision 2')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Open Private colors in Play' }));
    const route = await screen.findByLabelText('Play route');
    expect(JSON.parse(route.textContent ?? '')).toEqual([
      '?pattern=e30%3D&mode=edit',
      { accountBoard: board.id },
    ]);
  });

  test('deletes only after confirmation and removes the row', async () => {
    vi.spyOn(api, 'listAccountBoards').mockResolvedValue([board]);
    const remove = vi.spyOn(api, 'deleteAccountBoard').mockResolvedValue(undefined);
    renderPage('authenticated');
    fireEvent.click(await screen.findByRole('button', { name: 'Delete Private colors' }));
    const warning = screen.getByRole('group', { name: 'Confirm account board deletion' });
    expect(warning).toHaveTextContent(/Delete "Private colors" \(revision 2\) from account one\?/);
    expect(
      within(warning).getByText('Private colors', { selector: 'bdi[translate="no"]' }),
    ).toBeVisible();
    expect(within(warning).getByText('one', { selector: 'bdi[translate="no"]' })).toBeVisible();
    expect(remove).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm account board deletion' }));
    await waitFor(() => expect(remove).toHaveBeenCalledTimes(1));
    expect(remove.mock.calls[0][1]).toEqual(board);
    await waitFor(() => expect(screen.queryByText('Private colors')).toBeNull());
    expect(await screen.findByText(/Account board deleted/)).toBeVisible();
  });

  test('asks signed-out visitors to sign in and makes no board request', async () => {
    const list = vi.spyOn(api, 'listAccountBoards');
    renderPage('anonymous');
    expect(screen.getByText(/No active Game of Life session/)).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Sign in with Player Character' }));
    expect(start).toHaveBeenCalledWith('login');
    expect(list).not.toHaveBeenCalled();
  });
});
