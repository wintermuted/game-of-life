import { readSession, startIdentityFlow } from './session';
import { vi, describe, test, expect, afterEach } from 'vitest';

afterEach(() => vi.unstubAllGlobals());

describe('BFF session contract', () => {
  test('accepts authoritative anonymous sessions with browser-bound CSRF', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            authenticated: false,
            app: 'a',
            csrf: 'browser-csrf',
            username: 'not-anonymous-metadata',
          }),
          { status: 401 },
        ),
      ),
    );
    expect(await readSession()).toStrictEqual({
      authenticated: false,
      app: 'a',
      csrf: 'browser-csrf',
    });
  });

  test('accepts only a nonblank authenticated username and ignores other identity data', async () => {
    const fetcher = vi.fn();
    vi.stubGlobal('fetch', fetcher);
    const base = { authenticated: true, app: 'a', csrf: 'csrf', userId: 'immutable-app-id' };
    for (const username of ['fixture-player', undefined, '   ', 42]) {
      fetcher.mockResolvedValueOnce(
        new Response(JSON.stringify({ ...base, username, email: 'unused@example.com' })),
      );
      expect(await readSession()).toStrictEqual(
        username === 'fixture-player' ? { ...base, username } : base,
      );
    }
  });

  test('does not turn outages or malformed responses into anonymous or authorized state', async () => {
    const fetcher = vi.fn();
    vi.stubGlobal('fetch', fetcher);
    for (const [status, data] of [
      [503, { error: 'unavailable' }],
      [200, { authenticated: true, csrf: 'csrf', app: 'a' }],
      [200, { authenticated: false, csrf: 'csrf', app: 'a' }],
      [401, { authenticated: false, csrf: '', app: 'a' }],
    ] as const) {
      fetcher.mockResolvedValueOnce(new Response(JSON.stringify(data), { status }));
      await expect(readSession()).rejects.toThrow();
    }
  });

  test('refreshes CSRF before logout and refuses an already-ended session', async () => {
    const fetcher = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          authenticated: false,
          app: 'a',
          csrf: 'fresh-csrf',
        }),
        { status: 401 },
      ),
    );
    vi.stubGlobal('fetch', fetcher);
    await expect(startIdentityFlow('logout')).rejects.toThrow('Session already ended');
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  test('posts only current CSRF and the fixed return path and reports mutation failures', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            authenticated: true,
            app: 'a',
            csrf: 'fresh-csrf',
            userId: 'immutable-app-id',
          }),
        ),
      )
      .mockResolvedValueOnce(new Response('{}', { status: 403 }));
    vi.stubGlobal('fetch', fetcher);
    await expect(startIdentityFlow('logout')).rejects.toThrow('Identity flow unavailable');
    const [path, request] = fetcher.mock.calls[1];
    expect(path).toBe('/logout');
    expect(request.body.toString()).toBe('csrf=fresh-csrf&return=%2F');
    expect(request.credentials).toBe('same-origin');
  });
});
