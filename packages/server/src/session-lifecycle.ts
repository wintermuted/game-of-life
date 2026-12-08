import * as oidc from 'openid-client';
import type { Settings } from './config.js';
import type { Session } from './store.js';
import { activeExpiry, AuthorityUnavailable } from './protocol.js';

export type SessionIntent = 'read' | 'activity' | 'continue';
export interface IdleSession {
  expiresAt: number;
  serverNow: number;
  warning: boolean;
}

async function grant(
  settings: Settings,
  fetcher: typeof fetch,
  name: string,
  parameters: Record<string, string>,
  endpoint = `${settings.issuer}/oauth2/token`,
): Promise<Record<string, unknown> | undefined> {
  let response: Response;
  try {
    response = await fetcher(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: `urn:wintermuted:params:oauth:grant-type:${name}`,
        client_id: settings.clientId,
        client_secret: settings.clientSecret,
        ...parameters,
      }),
    });
    const data: unknown = await response.json();
    if (!data || typeof data !== 'object' || Array.isArray(data))
      throw new Error('Invalid grant response.');
    if (!response.ok) {
      if (response.status === 400 && 'error' in data && data.error === 'invalid_grant')
        return undefined;
      const code = 'error' in data && typeof data.error === 'string' ? data.error : 'unknown';
      console.error('Identity lifecycle grant rejected.', {
        endpoint: new URL(endpoint).pathname,
        status: response.status,
        retryAfter: response.headers.get('x-retry-after'),
        error: [
          'invalid_request',
          'unsupported_grant_type',
          'unauthorized_client',
          'invalid_client',
          'invalid_scope',
          'temporarily_unavailable',
          'server_error',
        ].includes(code)
          ? code
          : 'unknown',
      });
      throw new Error('Grant rejected.');
    }
    return data as Record<string, unknown>;
  } catch {
    throw new AuthorityUnavailable('Identity session lifecycle unavailable.');
  }
}

export async function sessionActivity(
  config: oidc.Configuration,
  settings: Settings,
  fetcher: typeof fetch,
  session: Session,
  intent: SessionIntent,
): Promise<IdleSession | undefined> {
  const endpoint = config.serverMetadata().player_character_session_activity_endpoint;
  if (endpoint !== `${settings.issuer}/oauth2/session-activity`)
    throw new AuthorityUnavailable('Identity session activity endpoint unavailable or untrusted.');
  const data = await grant(
    settings,
    fetcher,
    'session-activity',
    {
      subject_token: session.accessToken,
      intent,
    },
    endpoint,
  );
  if (!data) return undefined;
  const { expires_at: expires, server_now: now, warning, token_expires_at: tokenExpires } = data;
  if (
    typeof expires !== 'number' ||
    !Number.isFinite(expires) ||
    typeof now !== 'number' ||
    !Number.isFinite(now) ||
    typeof tokenExpires !== 'number' ||
    !Number.isFinite(tokenExpires) ||
    expires <= now ||
    expires - now > 901 ||
    tokenExpires <= now ||
    typeof warning !== 'boolean' ||
    warning !== expires - now <= 60
  )
    throw new AuthorityUnavailable('Identity returned inconsistent idle-session state.');
  return { expiresAt: expires * 1000, serverNow: now * 1000, warning };
}

export async function authorizeSession(
  config: oidc.Configuration,
  settings: Settings,
  fetcher: typeof fetch,
  session: Session,
): Promise<boolean> {
  const originalExpiry = await activeExpiry(config, settings, session);
  if (originalExpiry === undefined) return false;
  session.expires = Math.min(session.expires, originalExpiry);
  if (session.expires - Date.now() > 120000) return true;
  const data = await grant(settings, fetcher, 'session-renewal', {
    subject_token: session.accessToken,
  });
  if (!data) return false;
  if (
    typeof data.access_token !== 'string' ||
    !/^[A-Za-z0-9_-]{1,128}$/.test(data.access_token) ||
    data.access_token === session.accessToken ||
    data.token_type !== 'Bearer' ||
    data.scope !== 'openid' ||
    data.refresh_token !== undefined ||
    data.id_token !== undefined ||
    typeof data.expires_in !== 'number' ||
    !Number.isFinite(data.expires_in) ||
    data.expires_in <= 0 ||
    data.expires_in > 3600 ||
    typeof data.expires_at !== 'number' ||
    !Number.isFinite(data.expires_at) ||
    data.expires_at * 1000 <= Date.now() ||
    data.expires_at * 1000 > Date.now() + 3600000
  )
    throw new AuthorityUnavailable('Identity returned inconsistent replacement token.');
  const replacement = {
    ...session,
    accessToken: data.access_token,
    expires: data.expires_at * 1000,
  };
  const replacementExpiry = await activeExpiry(config, settings, replacement);
  if (replacementExpiry === undefined) return false;
  if (Math.abs(replacementExpiry - replacement.expires) > 1000)
    throw new AuthorityUnavailable('Identity returned inconsistent replacement expiry.');
  session.accessToken = replacement.accessToken;
  session.expires = Math.min(replacement.expires, replacementExpiry);
  return true;
}
