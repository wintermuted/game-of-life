import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { AccountBoardError, getSavedBoards, setSavedBoards } from '@game-of-life/api';
import { DEFAULT_RULES, DEFAULT_LIVE_CELL_COLOR } from '@game-of-life/core';
import * as api from '../../identity/boards';
import { useBoardImports } from './useBoardImports';
import { BoardImportsPanel } from './BoardImportsPanel';

const source = {
  boardId: 'browser-one',
  hash: btoa('{"1,2":"#abcdef"}'),
  title: 'Local one',
  updatedAt: 1,
  rules: DEFAULT_RULES,
  rulesLocked: false,
};
const record = {
  id: '00000000-0000-4000-8000-000000000001',
  title: source.title,
  grid: { '1,2': '#abcdef' },
  rules: DEFAULT_RULES,
  rulesLocked: false,
  revision: 1,
  updatedAt: new Date().toISOString(),
};
function Harness(): React.JSX.Element {
  const imports = useBoardImports('destination-one', 'csrf');
  return (
    <BoardImportsPanel
      imports={imports}
      destination="destination-one"
      scope="one:csrf"
      busy={imports.pending}
    />
  );
}
afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
  sessionStorage.clear();
});
describe('Selected browser-board copies', () => {
  test('reads the active session-storage library and restores legacy defaults without copying local-mode records', async () => {
    localStorage.setItem('gol.storage.savedBoards', JSON.stringify([source]));
    localStorage.setItem('gol.storage.mode', 'session');
    sessionStorage.setItem(
      'gol.storage.savedBoards',
      JSON.stringify([
        {
          hash: btoa('{"0,0":true}'),
          title: 'Legacy session board',
          updatedAt: 1,
        },
      ]),
    );
    const before = sessionStorage.getItem('gol.storage.savedBoards');
    const importer = vi.spyOn(api, 'importAccountBoard').mockResolvedValue(record);
    const { result } = renderHook(() => useBoardImports('one', 'csrf'));
    act(() => result.current.browse());
    expect(result.current.items?.map((item) => item.source.title)).toStrictEqual([
      'Legacy session board',
    ]);
    act(() => result.current.toggle(0));
    await act(async () => result.current.start());
    expect(importer.mock.calls[0][1]).toStrictEqual({
      title: 'Legacy session board',
      grid: { '0,0': DEFAULT_LIVE_CELL_COLOR },
      rules: DEFAULT_RULES,
      rulesLocked: true,
    });
    expect(sessionStorage.getItem('gol.storage.savedBoards')).toBe(before);
    expect(JSON.parse(localStorage.getItem('gol.storage.savedBoards')!)).toStrictEqual([source]);
  });
  test('requires selection and named destination confirmation; copies snapshots without changing originals', async () => {
    setSavedBoards([source, { ...source, boardId: 'not-selected', title: 'Keep local' }]);
    localStorage.setItem('gol.storage.favoriteBoards', '[{"hash":"favorite"}]');
    sessionStorage.setItem('draft', 'unsaved');
    const before = JSON.stringify(localStorage);
    const importer = vi.spyOn(api, 'importAccountBoard').mockResolvedValue(record);
    render(<Harness />);
    expect(importer).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Choose browser boards' }));
    expect(screen.getByRole('button', { name: 'Review selected copies / retry' })).toBeDisabled();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Local one' }));
    fireEvent.click(screen.getByRole('button', { name: 'Review selected copies / retry' }));
    const confirm = screen.getByRole('group', { name: 'Confirm copy to this account' });
    expect(confirm).toHaveTextContent(/Copy 1 selected board to account destination-one\?/);
    expect(
      within(confirm).getByText('destination-one', { selector: 'bdi[translate="no"]' }),
    ).toBeVisible();
    expect(screen.getByText('Local one', { selector: 'bdi[translate="no"]' })).toBeVisible();
    expect(importer).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm copy to this account' }));
    await screen.findByText(/Copy confirmed/);
    expect(importer).toHaveBeenCalledTimes(1);
    expect(importer.mock.calls[0][0]).toBe('destination-one');
    expect(importer.mock.calls[0][1]).toStrictEqual({
      title: source.title,
      grid: record.grid,
      rules: DEFAULT_RULES,
      rulesLocked: false,
    });
    expect(importer.mock.calls[0][2]).toMatch(/^[a-f0-9]{64}$/);
    expect(JSON.stringify(localStorage)).toBe(before);
    expect(sessionStorage.getItem('draft')).toBe('unsaved');
  });
  test('retains per-record partial outcomes and retries unconfirmed snapshots with the same key across browsing and remounts', async () => {
    setSavedBoards([source, { ...source, boardId: 'two', title: 'Local two' }]);
    const importer = vi
      .spyOn(api, 'importAccountBoard')
      .mockResolvedValueOnce(record)
      .mockRejectedValueOnce(new AccountBoardError('unavailable'))
      .mockResolvedValue(record);
    const { result, unmount } = renderHook(() => useBoardImports('one', 'csrf'));
    act(() => result.current.browse());
    act(() => {
      result.current.toggle(0);
      result.current.toggle(1);
    });
    await act(async () => result.current.start());
    expect(result.current.items?.map((item) => item.outcome)).toStrictEqual([
      'imported',
      'unavailable',
    ]);
    expect(result.current.message).toBe('import_stopped');
    const failed = importer.mock.calls[1];
    await act(async () => result.current.start());
    expect(importer).toHaveBeenCalledTimes(3);
    expect(importer.mock.calls[2][2]).toBe(failed[2]);
    expect(importer.mock.calls[2][1]).toStrictEqual(failed[1]);
    unmount();
    const fresh = renderHook(() => useBoardImports('one', 'csrf'));
    act(() => fresh.result.current.browse());
    act(() => fresh.result.current.toggle(1));
    await act(async () => fresh.result.current.start());
    expect(importer.mock.calls[3][2]).toBe(failed[2]);
    expect(getSavedBoards()).toHaveLength(2);
  });
  test('reports invalid local records individually and continues with valid records', async () => {
    setSavedBoards([{ ...source, boardId: 'bad', title: 'Broken', hash: btoa('[]') }, source]);
    const importer = vi.spyOn(api, 'importAccountBoard').mockResolvedValue(record);
    const { result } = renderHook(() => useBoardImports('one', 'csrf'));
    act(() => result.current.browse());
    act(() => {
      result.current.toggle(0);
      result.current.toggle(1);
    });
    await act(async () => result.current.start());
    expect(result.current.items?.map((item) => item.outcome)).toStrictEqual([
      'invalid_board',
      'imported',
    ]);
    expect(importer).toHaveBeenCalledTimes(1);
  });
  test('aborts an in-flight batch during unknown authority, retains successes, and blocks retry until revalidated', async () => {
    setSavedBoards([source, { ...source, boardId: 'two', title: 'Local two' }]);
    let finish: (value: typeof record) => void = (): void => {};
    const importer = vi
      .spyOn(api, 'importAccountBoard')
      .mockResolvedValueOnce(record)
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            finish = resolve;
          }),
      )
      .mockResolvedValue(record);
    const { result, rerender } = renderHook(
      ({ owner, csrf, unverified }) => useBoardImports(owner, csrf, unverified),
      {
        initialProps: {
          owner: 'one' as string | undefined,
          csrf: 'csrf' as string | undefined,
          unverified: false,
        },
      },
    );
    act(() => result.current.browse());
    act(() => {
      result.current.toggle(0);
      result.current.toggle(1);
    });
    let pending: Promise<void>;
    act(() => {
      pending = result.current.start();
    });
    await waitFor(() => expect(importer).toHaveBeenCalledTimes(2));
    const captured = importer.mock.calls[1];
    rerender({ owner: undefined, csrf: undefined, unverified: true });
    expect(captured[3].aborted).toBe(true);
    expect(result.current.items?.[0].outcome).toBe('imported');
    await act(async () => {
      finish(record);
      await pending;
    });
    await act(async () => result.current.start());
    expect(importer).toHaveBeenCalledTimes(2);
    rerender({ owner: 'one', csrf: 'csrf', unverified: false });
    await act(async () => result.current.start());
    expect(importer).toHaveBeenCalledTimes(3);
    expect(importer.mock.calls[2][1]).toStrictEqual(captured[1]);
    expect(importer.mock.calls[2][2]).toBe(captured[2]);
    expect(result.current.items?.map((item) => item.outcome)).toStrictEqual([
      'imported',
      'imported',
    ]);
  });
  test.each([
    { owner: undefined, csrf: undefined },
    { owner: 'other', csrf: 'csrf' },
    { owner: 'one', csrf: 'replacement' },
  ])(
    'clears a paused batch after confirmed session replacement or sign-out: %j',
    ({ owner, csrf }) => {
      setSavedBoards([source]);
      const { result, rerender } = renderHook(
        ({ owner, csrf, unverified }) => useBoardImports(owner, csrf, unverified),
        {
          initialProps: {
            owner: 'one' as string | undefined,
            csrf: 'csrf' as string | undefined,
            unverified: false,
          },
        },
      );
      act(() => result.current.browse());
      act(() => result.current.toggle(0));
      rerender({ owner: undefined, csrf: undefined, unverified: true });
      expect(result.current.items?.[0].selected).toBe(true);
      rerender({ owner, csrf, unverified: false });
      expect(result.current.items).toBeNull();
      rerender({ owner: 'one', csrf: 'csrf', unverified: false });
      expect(result.current.items).toBeNull();
    },
  );
  test('aborts and clears selection/results when the account or the same account session changes', async () => {
    setSavedBoards([source, { ...source, boardId: 'two' }]);
    let finish: (value: typeof record) => void = (): void => {};
    const importer = vi.spyOn(api, 'importAccountBoard').mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    const { result, rerender } = renderHook(({ csrf }) => useBoardImports('one', csrf), {
      initialProps: { csrf: 'old' },
    });
    act(() => result.current.browse());
    act(() => {
      result.current.toggle(0);
      result.current.toggle(1);
    });
    let pending: Promise<void>;
    act(() => {
      pending = result.current.start();
    });
    await waitFor(() => expect(importer).toHaveBeenCalledTimes(1));
    rerender({ csrf: 'new' });
    await act(async () => {
      finish(record);
      await pending;
    });
    expect(importer.mock.calls[0][3].aborted).toBe(true);
    expect(importer).toHaveBeenCalledTimes(1);
    expect(result.current.items).toBeNull();
    expect(result.current.pending).toBe(false);
  });
});
