import * as oidc from 'openid-client';
import { createLocalJWKSet, jwtVerify, type JSONWebKeySet } from 'jose';
import type { Settings } from './config.js';
import type { Session } from './store.js';

/**
 * An error for when the identity provider is unreachable or gives an inconsistent answer. The BFF
 * answers these with `503` so the client retries, instead of ending the session.
 */
export class AuthorityUnavailable extends Error {}

/** Returns the ID token's `preferred_username`, or `undefined` if it is missing or blank. */
export function preferredUsername(claims: oidc.IDToken): string | undefined {
  const value = claims.preferred_username;
  return typeof value === 'string' && value.trim() ? value : undefined;
}

/**
 * Returns a `fetch` that may only call the identity provider's `/api/auth/` endpoints.
 *
 * The returned function rejects any other URL with an `Error`, doesn't follow redirects, times out
 * after 5 seconds unless given a signal, and logs failed responses. In the local identity harness
 * it sends requests to `http://identity:3000` instead of the issuer's host.
 */
export function transport(settings: Settings): typeof fetch {
  return async (input, init): Promise<Response> => {
    const url = new URL(
      typeof input === 'string' ? input : input instanceof URL ? input.href : input.url,
    );
    if (url.origin !== new URL(settings.issuer).origin || !url.pathname.startsWith('/api/auth/')) {
      throw new Error('Unexpected identity endpoint.');
    }
    const local = process.env.LOCAL_IDENTITY_TEST === '1';
    const target = local ? new URL(url.pathname + url.search, 'http://identity:3000') : url;
    const response = await fetch(target, {
      ...init,
      redirect: 'manual',
      signal: init?.signal ?? AbortSignal.timeout(5000),
    });
    if (!response.ok)
      console.warn('Authority HTTP request failed.', {
        endpoint: url.pathname,
        status: response.status,
        retryAfter: response.headers.get('x-retry-after'),
      });
    return response;
  };
}

/**
 * Discovers the identity provider's OIDC configuration for this app's client.
 *
 * The client authenticates with `client_secret_post` and expects EdDSA-signed ID tokens. Plain
 * HTTP is only allowed in the local identity harness.
 *
 * @param settings - The BFF's settings.
 * @param fetcher - The `fetch` to call the provider with, from {@link transport}.
 */
export async function configuration(
  settings: Settings,
  fetcher: typeof fetch,
): Promise<oidc.Configuration> {
  return oidc.discovery(
    new URL(settings.issuer),
    settings.clientId,
    { client_secret: settings.clientSecret, id_token_signed_response_alg: 'EdDSA' },
    oidc.ClientSecretPost(settings.clientSecret),
    {
      [oidc.customFetch]: (url, options): Promise<Response> =>
        fetcher(url, {
          ...options,
          body:
            options.body instanceof Uint8Array ? new Uint8Array(options.body).buffer : options.body,
        }),
      timeout: 5,
      execute:
        process.env.LOCAL_IDENTITY_TEST === '1'
          ? [oidc.allowInsecureRequests, oidc.enableNonRepudiationChecks]
          : [oidc.enableNonRepudiationChecks],
    },
  );
}

/**
 * Asks the identity provider whether a session's access token is still active.
 *
 * @returns When the token expires, in milliseconds since the epoch, or `undefined` if the token is
 * no longer active.
 * @throws `AuthorityUnavailable` if introspection fails.
 * @throws `AuthorityUnavailable` if an active token's claims don't match the session and client,
 * or it has already expired.
 */
export async function activeExpiry(
  config: oidc.Configuration,
  settings: Settings,
  session: Session,
): Promise<number | undefined> {
  let result: Awaited<ReturnType<typeof oidc.tokenIntrospection>>;
  try {
    result = await oidc.tokenIntrospection(config, session.accessToken);
  } catch {
    throw new AuthorityUnavailable('Identity introspection unavailable.');
  }
  if (!result.active) return undefined;
  if (
    result.client_id !== settings.clientId ||
    result.sub !== session.subject ||
    result.sid !== session.sid ||
    result.iss !== settings.issuer ||
    result.scope !== 'openid' ||
    typeof result.exp !== 'number' ||
    result.exp * 1000 <= Date.now()
  ) {
    throw new AuthorityUnavailable('Identity returned inconsistent active-token claims.');
  }
  return result.exp * 1000;
}

/**
 * Returns whether a session's access token is still active at the identity provider.
 *
 * Throws {@link AuthorityUnavailable} like {@link activeExpiry}.
 */
export async function active(
  config: oidc.Configuration,
  settings: Settings,
  session: Session,
): Promise<boolean> {
  return (await activeExpiry(config, settings, session)) !== undefined;
}

/** The verified claims of a back-channel logout token. */
export interface Logout {
  /** The provider session ID to sign out. */
  sid: string;
  /** The token's unique ID, used to reject replays. */
  jti: string;
  /**
   * When to forget the token's ID for replay checks, in milliseconds since the epoch: its expiry
   * plus 5 seconds of clock tolerance.
   */
  expires: number;
}
/**
 * Verifies a back-channel logout token against the identity provider's signing keys.
 *
 * The token must be an EdDSA-signed `logout+jwt` for this client, issued within the last
 * 2 minutes with a lifetime of at most 2 minutes, and carry the back-channel logout event, a `sid`
 * and a `jti` but no `nonce`.
 *
 * @param token - The `logout_token` the provider posted.
 * @param settings - The BFF's settings.
 * @param fetcher - The `fetch` to load the provider's keys with, from {@link transport}.
 * @returns The claims needed to sign out the session.
 * @throws `AuthorityUnavailable` if the provider's keys can't be loaded.
 * @throws `Error` if the token's event, session or time claims are invalid. Signature and standard
 * claim failures throw the `jose` library's errors.
 */
export async function logoutClaims(
  token: string,
  settings: Settings,
  fetcher: typeof fetch,
): Promise<Logout> {
  let keys: JSONWebKeySet;
  try {
    const response = await fetcher(`${settings.issuer}/jwks`);
    if (!response.ok) throw new Error('JWKS unavailable.');
    keys = await response.json();
  } catch {
    throw new AuthorityUnavailable('Identity signing keys unavailable.');
  }
  const { payload } = await jwtVerify(token, createLocalJWKSet(keys), {
    issuer: settings.issuer,
    audience: settings.clientId,
    algorithms: ['EdDSA'],
    typ: 'logout+jwt',
    maxTokenAge: '120s',
    clockTolerance: 5,
    requiredClaims: ['iss', 'aud', 'iat', 'exp', 'jti', 'sid', 'events'],
  });
  const events = payload.events;
  const event =
    events && typeof events === 'object' && !Array.isArray(events)
      ? Reflect.get(events, 'http://schemas.openid.net/event/backchannel-logout')
      : undefined;
  if (
    !event ||
    typeof event !== 'object' ||
    Array.isArray(event) ||
    Object.keys(event).length ||
    payload.nonce !== undefined ||
    typeof payload.sid !== 'string' ||
    !payload.sid ||
    typeof payload.jti !== 'string' ||
    !payload.jti ||
    typeof payload.exp !== 'number' ||
    typeof payload.iat !== 'number' ||
    payload.exp <= payload.iat ||
    payload.exp - payload.iat > 120 ||
    payload.iat > Math.floor(Date.now() / 1000) + 5
  ) {
    throw new Error('Invalid logout event/session/time claims.');
  }
  return { sid: payload.sid, jti: payload.jti, expires: payload.exp * 1000 + 5000 };
}
