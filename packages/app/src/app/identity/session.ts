export interface IdentitySession {
  authenticated: boolean;
  app: string;
  csrf: string;
  userId?: string;
  username?: string;
}

export const localIdentityEnabled =
  import.meta.env.DEV && import.meta.env.VITE_LOCAL_IDENTITY === '1';

export async function readSession(signal?: AbortSignal): Promise<IdentitySession> {
  const response = await fetch('/api/session', {
    credentials: 'same-origin',
    cache: 'no-store',
    signal: signal
      ? AbortSignal.any([signal, AbortSignal.timeout(10000)])
      : AbortSignal.timeout(10000),
  });
  if (response.status !== 200 && response.status !== 401)
    throw new Error('Session service unavailable.');
  const data: unknown = await response.json();
  if (
    !data ||
    typeof data !== 'object' ||
    !('authenticated' in data) ||
    typeof data.authenticated !== 'boolean' ||
    !('app' in data) ||
    typeof data.app !== 'string' ||
    !('csrf' in data) ||
    typeof data.csrf !== 'string' ||
    !data.csrf ||
    (data.authenticated &&
      (!('userId' in data) || typeof data.userId !== 'string' || !data.userId)) ||
    data.authenticated !== (response.status === 200)
  )
    throw new Error('Invalid session response.');
  const username = 'username' in data ? data.username : undefined;
  return {
    authenticated: data.authenticated,
    app: data.app,
    csrf: data.csrf,
    ...(data.authenticated && 'userId' in data && typeof data.userId === 'string'
      ? { userId: data.userId }
      : {}),
    ...(data.authenticated && typeof username === 'string' && username.trim()
      ? { username }
      : {}),
  };
}

export async function startIdentityFlow(action: 'login' | 'logout'): Promise<void> {
  // Refresh the browser-bound CSRF and authoritative session immediately before mutation.
  const session = await readSession();
  if (action === 'logout' && !session.authenticated) throw new Error('Session already ended.');
  const response = await fetch(`/${action}`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ csrf: session.csrf, return: '/' }),
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error('Identity flow unavailable.');
  const data: unknown = await response.json();
  if (
    !data ||
    typeof data !== 'object' ||
    !('redirectTo' in data) ||
    typeof data.redirectTo !== 'string'
  )
    throw new Error('Invalid identity redirect.');
  const url = new URL(data.redirectTo);
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password)
    throw new Error('Invalid identity redirect.');
  window.location.assign(url.href);
}
