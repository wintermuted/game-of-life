import { readSession, startIdentityFlow } from './session';
import { vi, describe, test, expect, afterEach } from 'vitest';

afterEach(() => vi.unstubAllGlobals());

describe('BFF session contract', () => {
  test('ordinary preflights do not request the token-grant lifecycle endpoint', async () => {
    const fetcher = vi.fn().mockImplementation(async () =>
      Response.json({
        authenticated: true,
        app: 'a',
        csrf: 'csrf',
        userId: 'player',
      }),
    );
    vi.stubGlobal('fetch', fetcher);
    expect((await readSession()).authenticated).toBe(true);
    expect(fetcher.mock.calls[0][0]).toBe('/api/session');
    await expect(readSession(undefined, { intent: 'read' })).rejects.toThrow(
      'Invalid idle-session response',
    );
    expect(fetcher.mock.calls[1][0]).toBe('/api/session/lifecycle');
  });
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
    const base = {
      authenticated: true,
      app: 'a',
      csrf: 'csrf',
      userId: 'immutable-app-id',
      idle: { expiresAt: 900000, serverNow: 0, warning: false },
    };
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

  test('posts explicit activity with session CSRF and rejects missing or inconsistent idle metadata', async () => {
    const base = { authenticated: true, app: 'a', csrf: 'csrf', userId: 'user' };
    const fetcher = vi.fn().mockResolvedValueOnce(
      Response.json({
        ...base,
        idle: { expiresAt: 900000, serverNow: 0, warning: false },
      }),
    );
    vi.stubGlobal('fetch', fetcher);
    await readSession(undefined, { intent: 'continue', csrf: 'csrf' });
    const [path, request] = fetcher.mock.calls[0];
    expect(path).toBe('/api/session/activity');
    expect(request.method).toBe('POST');
    expect(request.body.toString()).toBe('intent=continue&csrf=csrf');
    for (const idle of [undefined, {}, { expiresAt: 60000, serverNow: 0, warning: false }]) {
      fetcher.mockResolvedValueOnce(Response.json({ ...base, idle }));
      await expect(readSession(undefined, { intent: 'read' })).rejects.toThrow(
        'Invalid idle-session response',
      );
    }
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
            idle: { expiresAt: 900000, serverNow: 0, warning: false },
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
