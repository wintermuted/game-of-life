import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { vi, describe, test, expect, afterEach } from 'vitest';
import Account from './Account';
import AccountMenu from './AccountMenu';
import { IdentityProvider } from '../identity/IdentityContext';
import * as identitySession from '../identity/session';

vi.mock('../identity/session', async (original) => ({
  ...(await original<typeof import('../identity/session')>()),
  identityEnabled: true,
}));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
function renderAccount(): void {
  render(
    <MemoryRouter>
      <IdentityProvider>
        <AccountMenu />
        <Account />
      </IdentityProvider>
    </MemoryRouter>,
  );
}
function session(authenticated: boolean, username?: string): Response {
  return new Response(
    JSON.stringify({
      authenticated,
      app: 'a',
      csrf: 'csrf',
      ...(authenticated
        ? {
            userId: 'app-user-id',
            deletionAvailable: true,
            username,
            idle: { expiresAt: 900000, serverNow: 0, warning: false },
          }
        : {}),
    }),
    { status: authenticated ? 200 : 401 },
  );
}

describe('Account session presentation', () => {
  test('shows loading then anonymous play and the real sign-in action', async () => {
    let resolve: (value: Response) => void = (): void => {};
    vi.stubGlobal(
      'fetch',
      vi.fn(
        () =>
          new Promise<Response>((done) => {
            resolve = done;
          }),
      ),
    );
    renderAccount();
    expect(screen.getByRole('status')).toHaveTextContent('Checking your session');
    resolve(session(false));
    expect(
      await screen.findByRole('button', { name: 'Sign in with Player Character' }),
    ).toBeVisible();
    expect(screen.getByRole('link', { name: 'Continue playing' })).toHaveAttribute(
      'href',
      '/play/select',
    );
    expect(screen.getByLabelText('User menu', { selector: 'summary' })).toHaveTextContent(
      'Sign in',
    );
  });

  test('presents immutable account IDs without invented profile data', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(async () => session(true)),
    );
    renderAccount();
    expect(await screen.findByText('app-user-id')).toBeVisible();
    expect(screen.getByLabelText('User menu', { selector: 'summary' })).toHaveTextContent(
      'Account',
    );
    expect(screen.getByRole('menuitem', { name: 'Account' })).toHaveAttribute('href', '/account');
    expect(screen.getByRole('menuitem', { name: 'Local profile' })).toHaveAttribute(
      'href',
      '/profile',
    );
    expect(screen.getByRole('menuitem', { name: 'My boards' })).toHaveAttribute(
      'href',
      '/account/boards',
    );
    expect(screen.getByRole('link', { name: 'My boards' })).toHaveAttribute(
      'href',
      '/account/boards',
    );
    expect(screen.getByText(/No email or profile details/)).toBeVisible();
    expect(screen.queryByText(/@example/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeVisible();
    const deletion = screen.getByRole('link', {
      name: 'Review shared-account deletion (opens a new tab)',
    });
    expect(deletion).toHaveAttribute('href', '/account/deletion');
    expect(deletion).toHaveAttribute('target', '_blank');
    expect(deletion).toHaveAttribute('rel', 'noopener noreferrer');
    expect(deletion).toHaveAccessibleDescription(/Browser boards and unsaved grids are kept/);
  });

  test('uses the signed-in username as the visible and accessible menu trigger without renaming actions', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(session(true, 'fixture-player')));
    renderAccount();
    const trigger = await screen.findByLabelText('fixture-player', { selector: 'summary' });
    expect(trigger).toHaveTextContent('fixture-player');
    expect(trigger).toHaveAccessibleName('fixture-player');
    expect(screen.getByRole('menuitem', { name: 'Account' })).toHaveAttribute('href', '/account');
    expect(screen.getByRole('menuitem', { name: 'Sign out' })).toHaveAttribute('href', '/sign-out');
  });

  test('shows unavailable without sign-in claims and recovers through session check', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(new Response('{}', { status: 503 }))
      .mockResolvedValueOnce(session(true));
    vi.stubGlobal('fetch', fetcher);
    renderAccount();
    expect(await screen.findByRole('alert')).toBeVisible();
    expect(screen.getByRole('status')).toHaveTextContent('could not be checked');
    expect(screen.getByText('Account unavailable')).toBeVisible();
    expect(screen.queryByRole('menuitem', { name: 'Sign out' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Sign in with Player Character' })).toBeNull();
    expect(screen.queryByRole('link', { name: /Review shared-account deletion/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Check session' }));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Signed in'));
  });

  test('reports failed logout and rechecks the authoritative session', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(session(true))
      .mockResolvedValueOnce(session(true))
      .mockResolvedValueOnce(new Response('{}', { status: 503 }))
      .mockResolvedValueOnce(session(false));
    vi.stubGlobal('fetch', fetcher);
    renderAccount();
    fireEvent.click(await screen.findByRole('button', { name: 'Sign out' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('could not be completed');
    expect(screen.getByRole('status')).toHaveTextContent('No active Game of Life session');
  });

  test('restored navigation clears the latch and rechecks the authoritative session', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(session(false))
      .mockResolvedValueOnce(session(true))
      .mockResolvedValueOnce(session(false));
    vi.stubGlobal('fetch', fetcher);
    const start = vi.spyOn(identitySession, 'startIdentityFlow').mockResolvedValue(undefined);
    renderAccount();
    fireEvent.click(await screen.findByRole('button', { name: 'Sign in with Player Character' }));
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent('Opening Player Character'),
    );
    fireEvent(window, new PageTransitionEvent('pageshow', { persisted: false }));
    expect(fetcher).toHaveBeenCalledTimes(1);

    fireEvent(window, new PageTransitionEvent('pageshow', { persisted: true }));
    expect(await screen.findByRole('button', { name: 'Sign out' })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Check session' }));
    expect(
      await screen.findByRole('button', { name: 'Sign in with Player Character' }),
    ).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Sign in with Player Character' }));
    await waitFor(() => expect(start).toHaveBeenCalledTimes(2));
  });
});
