import { StrictMode } from 'react';
import { act, fireEvent, render, screen, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { IdentityProvider } from './IdentityContext';
import { SessionNotice } from './SessionNotice';
import { useIdentity } from './useIdentity';

vi.mock('./session', async (original) => ({
  ...(await original<typeof import('./session')>()),
  localIdentityEnabled: true,
}));
function reply(seconds = 900, authenticated = true): Response {
  const now = Date.now();
  return Response.json(
    {
      authenticated,
      app: 'a',
      csrf: 'session-csrf',
      ...(authenticated
        ? {
            userId: 'player',
            username: 'real-player',
            idle: { expiresAt: now + seconds * 1000, serverNow: now, warning: seconds <= 60 },
          }
        : {}),
    },
    { status: authenticated ? 200 : 401 },
  );
}
function Probe(): React.JSX.Element {
  const identity = useIdentity();
  return (
    <>
      <output data-testid="session-state">{identity.status}</output>
      <button onClick={() => void identity.refresh()}>Recheck</button>
      <input aria-label="Unsaved editor" defaultValue="unsaved cells" />
      <SessionNotice />
    </>
  );
}
async function mount(): Promise<void> {
  vi.spyOn(document, 'hasFocus').mockReturnValue(true);
  await act(async () => {
    render(
      <StrictMode>
        <MemoryRouter initialEntries={['/play']}>
          <IdentityProvider>
            <Probe />
          </IdentityProvider>
        </MemoryRouter>
      </StrictMode>,
    );
  });
}
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
describe('visible activity and idle lifecycle', () => {
  test.each(['active', 'warning', 'hidden', 'anonymous'] as const)(
    'trusted activity waits for a pending read and rechecks the %s state before posting',
    async (outcome) => {
      vi.useFakeTimers();
      const listeners = vi.spyOn(document, 'addEventListener');
      const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
      const fetcher = vi.fn().mockImplementation(() => Promise.resolve(reply()));
      vi.stubGlobal('fetch', fetcher);
      await mount();
      let finishRead: (response: Response) => void = () => {
        throw new Error('No pending read.');
      };
      fetcher.mockImplementationOnce(
        () =>
          new Promise<Response>((resolve) => {
            finishRead = resolve;
          }),
      );
      await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Recheck' })));
      const activity = listeners.mock.calls.find(([type]) => type === 'pointerdown')?.[1];
      expect(typeof activity).toBe('function');
      if (typeof activity !== 'function') throw new Error('Missing activity listener.');
      await act(async () => activity.call(document, { isTrusted: true } as Event));
      expect(fetcher.mock.calls.filter(([, options]) => options?.method === 'POST')).toHaveLength(
        0,
      );
      if (outcome === 'hidden') hidden.mockReturnValue(true);
      await act(async () =>
        finishRead(reply(outcome === 'warning' ? 55 : 900, outcome !== 'anonymous')),
      );
      const posts = fetcher.mock.calls.filter(([, options]) => options?.method === 'POST');
      expect(posts).toHaveLength(outcome === 'active' ? 1 : 0);
      if (outcome === 'active')
        expect(posts[0][1].body.toString()).toBe('intent=activity&csrf=session-csrf');
    },
  );

  test('StrictMode recovers aborted reads; final minute requires explicit continuation without remounting edits', async () => {
    vi.useFakeTimers();
    const fetcher = vi
      .fn()
      .mockImplementation((_url, options) =>
        Promise.resolve(reply(options?.method === 'POST' ? 900 : 60)),
      );
    vi.stubGlobal('fetch', fetcher);
    await mount();
    expect(screen.getByTestId('session-state')).toHaveTextContent('authenticated');
    expect(screen.getByRole('button', { name: 'Stay signed in' })).toBeVisible();
    fireEvent.change(screen.getByLabelText('Unsaved editor'), {
      target: { value: 'edited cells' },
    });
    fireEvent.pointerMove(document);
    fireEvent.keyDown(document, { key: 'a' });
    await act(async () => {});
    expect(fetcher.mock.calls.filter(([, options]) => options?.method === 'POST')).toHaveLength(0);
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Stay signed in' })));
    const posts = fetcher.mock.calls.filter(([, options]) => options?.method === 'POST');
    expect(posts).toHaveLength(1);
    expect(posts[0][1].body.toString()).toBe('intent=continue&csrf=session-csrf');
    expect(screen.queryByRole('button', { name: 'Stay signed in' })).toBeNull();
    expect(screen.getByLabelText('Unsaved editor')).toHaveValue('edited cells');
  });

  test('idle expiry rechecks authority and detaches identity without navigation or discarding edits', async () => {
    vi.useFakeTimers();
    const expires = Date.now() + 2000;
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockImplementation(() =>
          Promise.resolve(Date.now() < expires ? reply(2) : reply(0, false)),
        ),
    );
    await mount();
    await act(async () => vi.advanceTimersByTimeAsync(2100));
    expect(screen.getByTestId('session-state')).toHaveTextContent('anonymous');
    expect(screen.getByLabelText('Unsaved editor')).toHaveValue('unsaved cells');
    expect(screen.getByText(/You can keep playing anonymously/)).toBeVisible();
  });

  test('hidden tabs do not poll or report activity; becoming visible rechecks without extending', async () => {
    vi.useFakeTimers();
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    const fetcher = vi.fn().mockImplementation(() => Promise.resolve(reply()));
    vi.stubGlobal('fetch', fetcher);
    await mount();
    const initial = fetcher.mock.calls.length;
    fireEvent.pointerDown(document);
    await act(async () => vi.advanceTimersByTimeAsync(61000));
    expect(fetcher).toHaveBeenCalledTimes(initial);
    hidden.mockReturnValue(false);
    await act(async () => fireEvent(document, new Event('visibilitychange')));
    expect(fetcher).toHaveBeenCalledTimes(initial + 1);
    expect(fetcher.mock.calls.every(([, options]) => !options.method)).toBe(true);
  });

  test('polling observes cross-app logout and outage remains unavailable rather than anonymous', async () => {
    vi.useFakeTimers();
    const fetcher = vi.fn().mockImplementation(() => Promise.resolve(reply()));
    vi.stubGlobal('fetch', fetcher);
    await mount();
    fetcher.mockImplementation(() => Promise.resolve(Response.json({}, { status: 503 })));
    await act(async () => vi.advanceTimersByTimeAsync(30000));
    expect(screen.getByTestId('session-state')).toHaveTextContent('unavailable');
    expect(screen.getByText(/identity service is unavailable/)).toBeVisible();
    fetcher.mockImplementation(() => Promise.resolve(reply(0, false)));
    await act(async () => vi.advanceTimersByTimeAsync(30000));
    expect(screen.getByTestId('session-state')).toHaveTextContent('anonymous');
    expect(screen.getByLabelText('Unsaved editor')).toHaveValue('unsaved cells');
  });
});
