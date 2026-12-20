/** The idle timeout of a signed-in session. */
export interface IdleSession {
  /** When the session expires, in server epoch milliseconds. */
  expiresAt: number;
  /** The server's clock when it answered, in epoch milliseconds. */
  serverNow: number;
  /** Whether the session expires within a minute. */
  warning: boolean;
}
/** The hosted identity session, as reported by the session API. */
export interface IdentitySession {
  /** Whether a user is signed in. */
  authenticated: boolean;
  /** The app the session belongs to. */
  app: string;
  /** The CSRF token to send with writes. */
  csrf: string;
  /** The signed-in user's id. Unset when signed out. */
  userId?: string;
  /** The signed-in user's display name. Unset when signed out or blank. */
  username?: string;
  /** Whether the account can be deleted. Unset means it can't. */
  deletionAvailable?: boolean;
  /**
   * The idle timeout. Unset when signed out or when the server didn't send a
   * valid one.
   */
  idle?: IdleSession;
}

/**
 * Whether hosted sign-in is on: in development with `VITE_LOCAL_IDENTITY=1`,
 * or in a `hosted-development` production build served from `/` with
 * `VITE_HOSTED_IDENTITY=1`.
 */
export const identityEnabled =
  (import.meta.env.DEV && import.meta.env.VITE_LOCAL_IDENTITY === '1') ||
  (import.meta.env.PROD &&
    import.meta.env.MODE === 'hosted-development' &&
    import.meta.env.BASE_URL === '/' &&
    import.meta.env.VITE_HOSTED_IDENTITY === '1' &&
    import.meta.env.VITE_LOCAL_IDENTITY === undefined);

/**
 * Returns whether a value is a valid idle timeout: it expires in the future,
 * within 901 seconds, and `warning` is set exactly when it expires within a
 * minute.
 */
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

/**
 * Fetches the current identity session from the server. Times out after 10
 * seconds.
 *
 * @param signal - Aborts the request. Defaults to only the timeout.
 * @param lifecycle - The session lifecycle call to make instead of a plain
 * read: `read` reads the session with its idle timeout, and `activity` or
 * `continue` extends the session, which needs the current CSRF token.
 * Defaults to a plain read.
 * @returns The validated session.
 * @throws `Error` if the service is unavailable, the response is malformed, or
 * a lifecycle call for a signed-in user returns no valid idle timeout.
 */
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

/**
 * Starts signing in or out by posting to the identity server, then sends the
 * browser to the redirect it returns. Times out after 10 seconds.
 *
 * @throws `Error` if signing out with no session, the identity service is
 * unavailable, or the redirect URL is missing, not http(s), or has
 * credentials.
 */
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
