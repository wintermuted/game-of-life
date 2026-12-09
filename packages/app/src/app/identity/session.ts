export interface IdleSession {
  expiresAt: number;
  serverNow: number;
  warning: boolean;
}
export interface IdentitySession {
  authenticated: boolean;
  app: string;
  csrf: string;
  userId?: string;
  username?: string;
  deletionAvailable?: boolean;
  idle?: IdleSession;
}

export const identityEnabled =
  (import.meta.env.DEV && import.meta.env.VITE_LOCAL_IDENTITY === '1') ||
  (import.meta.env.PROD &&
    import.meta.env.MODE === 'hosted-development' &&
    import.meta.env.BASE_URL === '/' &&
    import.meta.env.VITE_HOSTED_IDENTITY === '1' &&
    import.meta.env.VITE_LOCAL_IDENTITY === undefined);

function validIdle(value: unknown): value is IdleSession {
  return (
    Boolean(value) &&
    typeof value === 'object' &&
    value !== null &&
    'expiresAt' in value &&
    typeof value.expiresAt === 'number' &&
    Number.isFinite(value.expiresAt) &&
    'serverNow' in value &&
    typeof value.serverNow === 'number' &&
    Number.isFinite(value.serverNow) &&
    value.expiresAt > value.serverNow &&
    value.expiresAt - value.serverNow <= 901000 &&
    'warning' in value &&
    typeof value.warning === 'boolean' &&
    value.warning === value.expiresAt - value.serverNow <= 60000
  );
}

export async function readSession(
  signal?: AbortSignal,
  lifecycle?: { intent: 'read' } | { intent: 'activity' | 'continue'; csrf: string },
): Promise<IdentitySession> {
  const activity = lifecycle?.intent !== 'read' ? lifecycle : undefined;
  const path = activity
    ? '/api/session/activity'
    : lifecycle
      ? '/api/session/lifecycle'
      : '/api/session';
  const response = await fetch(path, {
    ...(activity
      ? {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams(activity),
        }
      : {}),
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
  const idle = 'idle' in data && validIdle(data.idle) ? data.idle : undefined;
  if (data.authenticated && lifecycle && !idle) throw new Error('Invalid idle-session response.');
  return {
    authenticated: data.authenticated,
    app: data.app,
    csrf: data.csrf,
    ...(data.authenticated && 'userId' in data && typeof data.userId === 'string'
      ? { userId: data.userId }
      : {}),
    ...(data.authenticated && typeof username === 'string' && username.trim() ? { username } : {}),
    ...(data.authenticated && 'deletionAvailable' in data && data.deletionAvailable === true
      ? { deletionAvailable: true }
      : {}),
    ...(data.authenticated && idle ? { idle } : {}),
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
