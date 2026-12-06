import { describe, test, expect, vi, afterEach } from 'vitest';
import { DEFAULT_RULES } from '@game-of-life/core';
import { listAccountBoards, saveAccountBoard, loadAccountBoard } from './boards';
import * as sessions from './session';
vi.mock('./session', async (original) => ({
  ...(await original<typeof import('./session')>()),
  localIdentityEnabled: true,
}));
const record = {
  id: '00000000-0000-4000-8000-000000000001',
  revision: 1,
  updatedAt: new Date().toISOString(),
  title: 'Mine',
  grid: { '1,2': '#abcdef' },
  rules: DEFAULT_RULES,
  rulesLocked: true,
};
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
describe('Authoritative account board adapter', () => {
  test('uses current session-bound CSRF, no browser owner, and explicit revision updates', async () => {
    vi.spyOn(sessions, 'readSession').mockResolvedValue({
      authenticated: true,
      userId: 'one',
      app: 'a',
      csrf: 'fresh',
    });
    const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify(record)));
    vi.stubGlobal('fetch', fetcher);
    expect(
      await saveAccountBoard('one', record, new AbortController().signal, record),
    ).toStrictEqual(record);
    const [path, options] = fetcher.mock.calls[0];
    expect(path).toBe('/api/boards/' + record.id);
    expect(options.headers['X-CSRF-Token']).toBe('fresh');
    expect(JSON.parse(options.body)).toStrictEqual({
      snapshot: {
        title: record.title,
        grid: record.grid,
        rules: record.rules,
        rulesLocked: record.rulesLocked,
      },
      revision: 1,
    });
    expect(options.body).not.toContain('userId');
    expect(sessions.readSession).toHaveBeenCalledTimes(2);
  });
  test('rejects switched accounts before a request and after a pending load', async () => {
    const read = vi
      .spyOn(sessions, 'readSession')
      .mockResolvedValue({ authenticated: true, userId: 'two', app: 'a', csrf: 'new' });
    const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify(record)));
    vi.stubGlobal('fetch', fetcher);
    await expect(listAccountBoards('one', new AbortController().signal)).rejects.toMatchObject({
      code: 'session_changed',
    });
    expect(fetcher).not.toHaveBeenCalled();
    read.mockResolvedValueOnce({ authenticated: true, userId: 'one', app: 'a', csrf: 'old' });
    await expect(
      loadAccountBoard('one', record.id, new AbortController().signal),
    ).rejects.toMatchObject({ code: 'session_changed' });
  });
  test('keeps stale revisions and backend failures explicit, and rejects malformed success', async () => {
    vi.spyOn(sessions, 'readSession').mockResolvedValue({
      authenticated: true,
      userId: 'one',
      app: 'a',
      csrf: 'fresh',
    });
    const fetcher = vi.fn();
    vi.stubGlobal('fetch', fetcher);
    for (const [status, code] of [
      [409, 'revision_conflict'],
      [503, 'unavailable'],
      [401, 'session_ended'],
      [404, 'board_not_found'],
    ] as const) {
      fetcher.mockResolvedValueOnce(new Response('{}', { status }));
      await expect(
        saveAccountBoard('one', record, new AbortController().signal, record),
      ).rejects.toMatchObject({ code });
    }
    fetcher.mockResolvedValueOnce(new Response(JSON.stringify({ ...record, rules: {} })));
    await expect(
      loadAccountBoard('one', record.id, new AbortController().signal),
    ).rejects.toMatchObject({ code: 'unavailable' });
  });
});
