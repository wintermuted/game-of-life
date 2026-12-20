import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { createServer as createTlsServer } from 'node:https';
import { readFile } from 'node:fs/promises';
import * as oidc from 'openid-client';
import { settings, pool } from './config.js';
import { Store, opaque, type Session } from './store.js';
import { localUiOrigin, proxyLocalUi } from './local-ui.js';
import { BoardStore, BoardRequestError, boardRequest } from './boards.js';
import { cleanupSecret, cleanupEndpoint } from './account-cleanup.js';
import { hostedRuntime, trustedIngress } from './hosted.js';
import { hostedUi } from './hosted-ui.js';
import {
  authorizeSession,
  sessionActivity,
  type IdleSession,
  type SessionIntent,
} from './session-lifecycle.js';
import {
  active,
  configuration,
  transport,
  logoutClaims,
  preferredUsername,
  AuthorityUnavailable,
} from './protocol.js';

const hosted = hostedRuntime();
const packagedUi = hosted ? await hostedUi(hosted.assets) : undefined;
const config = await settings();
const uiOrigin = localUiOrigin();
const database = pool();
const store = new Store(database, config);
const cleanupBearer = await cleanupSecret(
  process.env.GAME_OF_LIFE_CLEANUP_SECRET_FILE,
  hosted ? process.env.GAME_OF_LIFE_CLEANUP_SECRET : undefined,
);
if (hosted && !cleanupBearer)
  throw new Error('Hosted account cleanup requires its dedicated secret.');
const boards = new BoardStore(database);
const fetcher = transport(config);
const provider = await configuration(config, fetcher);
const origin = new URL(config.origin);
const secure = origin.protocol === 'https:';
const prefix = secure ? '__Host-life_' : 'life_';
const sessionCookie = `${prefix}session`;
const flowCookie = `${prefix}flow`;
const csrfCookie = `${prefix}csrf`;

/** Returns a request's cookies by name. Values are not URL-decoded. */
function cookies(request: IncomingMessage): Map<string, string> {
  return new Map(
    (request.headers.cookie ?? '').split(';').map((part): [string, string] => {
      const [name, ...value] = part.trim().split('=');
      return [name, value.join('=')];
    }),
  );
}
/** Adds an HttpOnly app-wide cookie lasting `maxAge` seconds, `Secure` over HTTPS. */
function cookie(response: ServerResponse, name: string, value: string, maxAge: number): void {
  const previous = response.getHeader('Set-Cookie');
  const values = previous
    ? Array.isArray(previous)
      ? previous.map(String)
      : [String(previous)]
    : [];
  response.setHeader('Set-Cookie', [
    ...values,
    `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure ? '; Secure' : ''}`,
  ]);
}
/** Sets the no-cache, no-referrer, no-sniff and strict CSP headers every response starts with. */
function headers(response: ServerResponse): void {
  response.setHeader('Cache-Control', 'no-store');
  response.setHeader('Referrer-Policy', 'no-referrer');
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader(
    'Content-Security-Policy',
    `default-src 'none'; connect-src 'self'; form-action 'self' ${new URL(config.issuer).origin}; base-uri 'none'; frame-ancestors 'none'`,
  );
}
/** Sends a JSON response with a status code. */
function json(response: ServerResponse, status: number, data: unknown): void {
  response.writeHead(status, { 'Content-Type': 'application/json' });
  response.end(JSON.stringify(data));
}
/** Sends a `303 See Other` redirect to a URL. */
function redirect(response: ServerResponse, url: string): void {
  response.writeHead(303, { Location: url });
  response.end();
}
/** Returns text with HTML special characters escaped as numeric character references. */
function escape(value: string): string {
  return value.replace(/[&<>"']/g, (character): string => `&#${character.charCodeAt(0)};`);
}
/** Sends the identity diagnostic page with the session state and a sign-in or sign-out form. */
function probe(
  response: ServerResponse,
  session: Session | undefined,
  csrf: string,
  note = '',
): void {
  response.setHeader('Referrer-Policy', 'strict-origin');
  response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  response.end(
    `<!doctype html><html lang="en"><meta name="viewport" content="width=device-width"><title>Game of Life BFF ${config.app}</title><h1>Game of Life identity diagnostic</h1><p role="status">${escape(note)}</p><p>${session ? `App identity: ${escape(session.userId)}` : 'No app session.'}</p><form method="post" action="/${session ? 'logout' : 'login'}"><input type="hidden" name="csrf" value="${escape(csrf)}"><button>${session ? 'Sign out of this browser session' : 'Sign in with Player Character'}</button></form><p><a href="/protected">Protected session probe</a></p><p>No boards or browser storage are accessed by this diagnostic.</p></html>`,
  );
}
/** An error for a malformed request, answered with `400` and its message. */
class InvalidRequest extends Error {}
/** An error for a request that fails an origin or CSRF check, answered with `403`. */
class ForbiddenRequest extends Error {}
/**
 * Reads a URL-encoded form body.
 *
 * @throws `InvalidRequest` if the body is not a form or is over 16 KB.
 */
async function body(request: IncomingMessage): Promise<URLSearchParams> {
  if (request.headers['content-type']?.split(';')[0] !== 'application/x-www-form-urlencoded') {
    throw new InvalidRequest('Expected form body.');
  }
  let text = '';
  for await (const chunk of request) {
    text += chunk;
    if (Buffer.byteLength(text) > 16384) throw new InvalidRequest('Body exceeds 16 KB.');
  }
  return new URLSearchParams(text);
}
/** Returns the request's session, checked and renewed with the provider, or `undefined`. */
async function protectedSession(request: IncomingMessage): Promise<Session | undefined> {
  return store.admit(cookies(request).get(sessionCookie) ?? '', (session): Promise<boolean> =>
    authorizeSession(provider, config, fetcher, session),
  );
}

/** Handles an OIDC back-channel logout, signing out the provider session's app sessions. */
async function backchannel(request: IncomingMessage, response: ServerResponse): Promise<void> {
  try {
    const fields = await body(request);
    const tokens = fields.getAll('logout_token');
    if (tokens.length !== 1 || !tokens[0]) throw new InvalidRequest('Missing logout token.');
    let claims: Awaited<ReturnType<typeof logoutClaims>>;
    try {
      claims = await logoutClaims(tokens[0], config, fetcher);
    } catch (error) {
      if (error instanceof AuthorityUnavailable) throw error;
      throw new InvalidRequest('Invalid signed logout token.');
    }
    await store.logout(claims.jti, claims.sid, claims.expires);
    response.writeHead(204).end();
  } catch (error) {
    console.warn('Back-channel validation or persistence failed.');
    json(response, error instanceof InvalidRequest ? 400 : 503, {
      error: 'Logout callback rejected or unavailable.',
    });
  }
}

/** Serves a UI path from the packaged or local UI; throws `Error` if neither is configured. */
async function ui(path: string, response: ServerResponse): Promise<void> {
  if (packagedUi) return packagedUi(path.split('?')[0], response);
  if (uiOrigin) return proxyLocalUi(uiOrigin, path, response);
  throw new Error('UI not configured.');
}

const server = createServer(async (request, response): Promise<void> => {
  headers(response);
  try {
    if (hosted && !trustedIngress(request, config.origin, hosted))
      return json(response, 400, { error: 'Untrusted HTTPS ingress.' });
    if (request.url === '/health' && request.method === 'GET') {
      const ready = await database.query('SELECT version FROM schema_migrations WHERE version=4');
      if (!ready.rowCount) return json(response, 503, { error: 'Board migration unavailable.' });
      return json(response, 200, { status: 'ready' });
    }
    if (!hosted && request.headers.host !== origin.host)
      return json(response, 400, { error: 'Unexpected app host.' });
    const url = new URL(request.url ?? '/', config.origin);
    if (hosted && url.pathname === '/backchannel' && request.method === 'POST')
      return await backchannel(request, response);
    if (url.pathname === '/api/account-cleanup')
      return await cleanupEndpoint(request, response, store, cleanupBearer);
    if (url.pathname === '/account/deletion' && request.method === 'GET') {
      if (!cleanupBearer)
        return json(response, 503, { error: 'Shared-account deletion is not enrolled.' });
      return redirect(response, new URL('/account/deletion', config.issuer).href);
    }
    if (url.pathname === '/api/boards' || url.pathname.startsWith('/api/boards/')) {
      return await boardRequest(request, response, config.origin, boards, () =>
        protectedSession(request),
      );
    }
    if (request.method === 'POST' && ['/login', '/logout'].includes(url.pathname)) {
      const fields = await body(request);
      const jar = cookies(request);
      if (
        request.headers.origin !== config.origin ||
        fields.getAll('csrf').length !== 1 ||
        !fields.get('csrf') ||
        fields.get('csrf') !== jar.get(csrfCookie) ||
        (fields.has('return') && fields.get('return') !== '/')
      ) {
        console.warn('Diagnostic form rejected.', {
          originMatched: request.headers.origin === config.origin,
          csrfMatched: Boolean(fields.get('csrf')) && fields.get('csrf') === jar.get(csrfCookie),
        });
        return json(response, 403, { error: 'Origin, CSRF or return path rejected.' });
      }
      if (url.pathname === '/logout') {
        const session = await protectedSession(request);
        if (!session) return json(response, 401, { error: 'App session ended.' });
        await store.remove(session.id);
        cookie(response, sessionCookie, '', 0);
      }
      await store.prune();
      const id = opaque();
      const transaction = {
        purpose: url.pathname === '/login' ? ('login' as const) : ('logout' as const),
        state: oidc.randomState(),
        nonce: oidc.randomNonce(),
        verifier: oidc.randomPKCECodeVerifier(),
        returnPath: '/' as const,
        expires: Date.now() + 600000,
      };
      await store.transaction(id, transaction);
      cookie(response, flowCookie, id, 600);
      cookie(response, csrfCookie, '', 0);
      const destination =
        transaction.purpose === 'logout'
          ? oidc.buildEndSessionUrl(provider, {
              client_id: config.clientId,
              post_logout_redirect_uri: `${config.origin}/logged-out`,
              state: transaction.state,
            }).href
          : oidc.buildAuthorizationUrl(provider, {
              redirect_uri: `${config.origin}/callback`,
              response_type: 'code',
              scope: 'openid',
              state: transaction.state,
              nonce: transaction.nonce,
              code_challenge: await oidc.calculatePKCECodeChallenge(transaction.verifier),
              code_challenge_method: 'S256',
            }).href;
      if (request.headers.accept === 'application/json')
        return json(response, 200, { redirectTo: destination });
      return redirect(response, destination);
    }
    if (request.method === 'GET' && url.pathname === '/callback') {
      const transaction = await store.consume(cookies(request).get(flowCookie) ?? '');
      cookie(response, flowCookie, '', 0);
      if (
        !transaction ||
        transaction.purpose !== 'login' ||
        url.searchParams.getAll('state').length !== 1
      ) {
        return json(response, 400, {
          error: 'Missing or consumed browser-bound transaction. Restart sign-in.',
        });
      }
      let tokens: Awaited<ReturnType<typeof oidc.authorizationCodeGrant>>;
      try {
        tokens = await oidc.authorizationCodeGrant(provider, url, {
          pkceCodeVerifier: transaction.verifier,
          expectedState: transaction.state,
          expectedNonce: transaction.nonce,
          idTokenExpected: true,
        });
      } catch {
        console.warn('OIDC callback validation failed.');
        return json(response, 400, { error: 'OIDC callback rejected; restart sign-in.' });
      }
      const claims = tokens.claims();
      if (
        !claims ||
        typeof claims.sid !== 'string' ||
        !claims.sid ||
        !tokens.id_token ||
        tokens.refresh_token ||
        tokens.access_token.split('.').length === 3 ||
        typeof tokens.expires_in !== 'number' ||
        tokens.expires_in <= 0
      ) {
        return json(response, 400, {
          error: 'Expected a session-bound identity and opaque token without refresh.',
        });
      }
      const username = preferredUsername(claims);
      const session: Session = {
        id: opaque(),
        userId: '',
        sid: claims.sid,
        issuer: claims.iss,
        subject: claims.sub,
        ...(username === undefined ? {} : { username }),
        accessToken: tokens.access_token,
        expires: Date.now() + Math.min(tokens.expires_in, 3600) * 1000,
        csrf: opaque(),
      };
      if (
        !(await store.save(
          session,
          cookies(request).get(sessionCookie) ?? '',
          (current): Promise<boolean> => active(provider, config, current),
        ))
      )
        return json(response, 401, { error: 'Provider session ended.' });
      cookie(
        response,
        sessionCookie,
        session.id,
        Math.floor((session.expires - Date.now()) / 1000),
      );
      return redirect(response, config.origin + transaction.returnPath);
    }
    if (
      (request.method === 'GET' &&
        ['/protected', '/api/session', '/api/session/lifecycle'].includes(url.pathname)) ||
      (request.method === 'POST' && url.pathname === '/api/session/activity')
    ) {
      let intent: SessionIntent = 'read';
      let csrfField: string | null = null;
      const mutation = request.method === 'POST';
      if (mutation) {
        const fields = await body(request);
        const value = fields.get('intent');
        if (
          request.headers.origin !== config.origin ||
          fields.getAll('csrf').length !== 1 ||
          !fields.get('csrf') ||
          fields.get('csrf') !== cookies(request).get(csrfCookie)
        )
          throw new ForbiddenRequest('Origin or CSRF rejected.');
        if (
          fields.getAll('intent').length !== 1 ||
          (value !== 'activity' && value !== 'continue') ||
          [...fields.keys()].some((key) => !['csrf', 'intent'].includes(key))
        )
          throw new InvalidRequest('Invalid session activity.');
        intent = value;
        csrfField = fields.get('csrf');
      }
      let idle: IdleSession | undefined;
      const session = ['/protected', '/api/session'].includes(url.pathname)
        ? await protectedSession(request)
        : await store.admit(cookies(request).get(sessionCookie) ?? '', async (current) => {
            if (mutation && csrfField !== current.csrf)
              throw new ForbiddenRequest('Session CSRF rejected.');
            if (!(await authorizeSession(provider, config, fetcher, current))) return false;
            idle = await sessionActivity(provider, config, fetcher, current, intent);
            return Boolean(idle);
          });
      if (!session) cookie(response, sessionCookie, '', 0);
      if (url.pathname.startsWith('/api/session')) {
        const csrf = session?.csrf || cookies(request).get(csrfCookie) || opaque();
        cookie(response, csrfCookie, csrf, 900);
        if (session) cookie(response, sessionCookie, session.id, 900);
        return json(response, session ? 200 : 401, {
          authenticated: Boolean(session),
          app: config.app,
          ...(session ? { userId: session.userId } : {}),
          ...(session?.username ? { username: session.username } : {}),
          ...(session && cleanupBearer ? { deletionAvailable: true } : {}),
          ...(session && idle ? { idle } : {}),
          csrf,
        });
      }
      return json(
        response,
        session ? 200 : 401,
        session
          ? { app: config.app, userId: session.userId, permission: 'identity:probe' }
          : { error: 'No valid session.' },
      );
    }
    if (request.method === 'GET' && ['/', '/diagnostic', '/logged-out'].includes(url.pathname)) {
      let note = '';
      if (url.pathname === '/logged-out') {
        const transaction = await store.consume(cookies(request).get(flowCookie) ?? '');
        cookie(response, flowCookie, '', 0);
        if (
          !transaction ||
          transaction.purpose !== 'logout' ||
          url.searchParams.getAll('state').length !== 1 ||
          url.searchParams.get('state') !== transaction.state
        ) {
          return json(response, 400, {
            error: 'Provider logout completion unconfirmed: state rejected.',
          });
        }
        note = 'The identity provider ended this browser session. Other devices remain signed in.';
        if (uiOrigin || hosted) return redirect(response, config.origin + '/');
      }
      if ((uiOrigin || hosted) && url.pathname === '/')
        return await ui(url.pathname + url.search, response);
      const session = await protectedSession(request);
      const csrf = opaque();
      cookie(response, csrfCookie, csrf, 600);
      return probe(response, session, csrf, note);
    }
    if (
      (uiOrigin || hosted) &&
      request.method === 'GET' &&
      !/^\/(?:api(?:\/|$)|login(?:\/|$)|logout(?:\/|$)|callback(?:\/|$)|logged-out(?:\/|$)|backchannel(?:\/|$))/.test(
        url.pathname,
      )
    ) {
      return await ui(url.pathname + url.search, response);
    }
    json(response, 404, { error: 'Not found.' });
  } catch (error) {
    if (error instanceof BoardRequestError) {
      console.warn('Board request rejected.', { code: error.code, status: error.status });
      return json(response, error.status, { error: error.code });
    }
    const cause = error instanceof Error ? error.cause : undefined;
    console.error(
      error instanceof InvalidRequest || error instanceof ForbiddenRequest
        ? 'Invalid diagnostic request.'
        : error instanceof AuthorityUnavailable
          ? error.message
          : 'BFF request dependency failed.',
      {
        type: error instanceof Error ? error.name : 'unknown',
        code:
          cause && typeof cause === 'object' && 'code' in cause && typeof cause.code === 'string'
            ? cause.code
            : undefined,
      },
    );
    if (!response.headersSent)
      json(
        response,
        error instanceof InvalidRequest ? 400 : error instanceof ForbiddenRequest ? 403 : 503,
        {
          error:
            error instanceof InvalidRequest || error instanceof ForbiddenRequest
              ? error.message
              : 'Identity or application service unavailable; retry.',
        },
      );
    else response.destroy();
  }
});
server.requestTimeout = 10000;
server.headersTimeout = 10000;

const tls = hosted
  ? undefined
  : createTlsServer(
      {
        key: await readFile('/tls/key.pem'),
        cert: await readFile('/tls/cert.pem'),
      },
      async (request, response): Promise<void> => {
        headers(response);
        if (
          request.method !== 'POST' ||
          !['/backchannel', '/api/account-cleanup'].includes(request.url ?? '') ||
          request.headers.host !== `app-${config.app}.example.com:3443`
        ) {
          return json(response, 400, { error: 'Invalid callback endpoint.' });
        }
        try {
          if (request.url === '/api/account-cleanup')
            return await cleanupEndpoint(request, response, store, cleanupBearer);
          await backchannel(request, response);
        } catch (error) {
          console.warn('Back-channel validation or persistence failed.');
          const unavailable = !(error instanceof InvalidRequest);
          json(response, unavailable ? 503 : 400, {
            error: 'Logout callback rejected or unavailable.',
          });
        }
      },
    );
if (tls) tls.requestTimeout = 10000;
server.listen(3000, '0.0.0.0');
tls?.listen(3443, '0.0.0.0');
await store.prune();
const pruneTimer = setInterval((): void => {
  void store.prune().catch((): void => {
    console.error('Account/session retention sweep failed; records retained for retry.');
  });
}, 60000);
pruneTimer.unref();
/** Stops the retention sweep and the servers, then closes the database pool. */
function stop(): void {
  clearInterval(pruneTimer);
  server.close((): void => {
    if (tls)
      tls.close((): void => {
        void database.end();
      });
    else void database.end();
  });
}
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
