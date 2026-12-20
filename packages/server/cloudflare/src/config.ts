/** The public configuration keys the container accepts, all required. */
export const publicKeys = [
  'GAME_OF_LIFE_ORIGIN',
  'GAME_OF_LIFE_ISSUER',
  'GAME_OF_LIFE_CLIENT_ID',
  'PGHOST',
  'PGDATABASE',
  'PGUSER',
] as const;
/** The managed secret keys the container requires, each with a distinct value. */
export const secretKeys = [
  'GAME_OF_LIFE_CLIENT_SECRET',
  'GAME_OF_LIFE_STORAGE_SECRET',
  'GAME_OF_LIFE_EDGE_SECRET',
  'GAME_OF_LIFE_CLEANUP_SECRET',
  'PGPASSWORD',
] as const;

/** The Cloudflare Worker variables and secrets that configure the app container. */
export interface RuntimeEnv {
  /** The public configuration, keyed by the names in {@link publicKeys}. */
  LIFE_CONFIG: Record<string, string>;
  /** The approved configuration revision; a change restarts the container. */
  CONFIG_REVISION: string;
  /** The OIDC client secret for Player Character. */
  GAME_OF_LIFE_CLIENT_SECRET: string;
  /** The secret that derives the storage encryption key, at least 43 base64url characters. */
  GAME_OF_LIFE_STORAGE_SECRET: string;
  /** The shared secret the Worker sends to prove requests came through it. */
  GAME_OF_LIFE_EDGE_SECRET: string;
  /** The bearer secret for account cleanup requests, at least 43 base64url characters. */
  GAME_OF_LIFE_CLEANUP_SECRET: string;
  /** The `life_runtime` database password. */
  PGPASSWORD: string;
}

/**
 * Returns the environment variables for the app container, after validating the configuration
 * and secrets.
 *
 * Adds the fixed hosted settings (`NODE_ENV`, `GAME_OF_LIFE_RUNTIME`, `GAME_OF_LIFE_ASSETS` and
 * `PG_TLS`) to the public configuration and secrets.
 *
 * @throws `Error` if the configuration revision is missing or invalid.
 * @throws `Error` if the public configuration is incomplete or has unknown keys.
 * @throws `Error` if the origin or issuer isn't canonical HTTPS on separate hosts, or `PGUSER`
 * isn't `life_runtime`.
 * @throws `Error` if a secret is missing, the edge, storage or cleanup secret is shorter than 43
 * base64url characters, or two secrets are equal.
 */
export function containerEnvironment(env: RuntimeEnv): Record<string, string> {
  if (!/^[a-zA-Z0-9._-]{1,64}$/.test(env.CONFIG_REVISION ?? ''))
    throw new Error('An explicit approved configuration revision is required.');
  if (
    !env.LIFE_CONFIG ||
    Object.keys(env.LIFE_CONFIG).some((key) => !publicKeys.some((allowed) => allowed === key)) ||
    publicKeys.some((key) => typeof env.LIFE_CONFIG[key] !== 'string' || !env.LIFE_CONFIG[key])
  )
    throw new Error('Only the complete public configuration allowlist is accepted.');
  const origin = new URL(env.LIFE_CONFIG.GAME_OF_LIFE_ORIGIN);
  const issuer = new URL(env.LIFE_CONFIG.GAME_OF_LIFE_ISSUER);
  if (
    origin.protocol !== 'https:' ||
    origin.origin !== env.LIFE_CONFIG.GAME_OF_LIFE_ORIGIN ||
    issuer.protocol !== 'https:' ||
    issuer.href !== `${issuer.origin}/api/auth` ||
    origin.hostname === issuer.hostname ||
    origin.username ||
    origin.password ||
    issuer.username ||
    issuer.password ||
    env.LIFE_CONFIG.PGUSER !== 'life_runtime'
  )
    throw new Error('Canonical HTTPS origins and the separate runtime role are required.');
  const values: Record<string, string> = {
    ...env.LIFE_CONFIG,
    NODE_ENV: 'production',
    GAME_OF_LIFE_RUNTIME: 'hosted',
    GAME_OF_LIFE_ASSETS: '/app/public',
    PG_TLS: 'require',
  };
  for (const key of secretKeys) {
    if (typeof env[key] !== 'string' || !env[key])
      throw new Error('A managed runtime secret is missing.');
    values[key] = env[key];
  }
  for (const key of [
    'GAME_OF_LIFE_EDGE_SECRET',
    'GAME_OF_LIFE_STORAGE_SECRET',
    'GAME_OF_LIFE_CLEANUP_SECRET',
  ] as const) {
    if (!/^[A-Za-z0-9_-]{43,}$/.test(env[key]))
      throw new Error('Dedicated random base64url secrets are required.');
  }
  if (new Set(secretKeys.map((key) => env[key])).size !== secretKeys.length)
    throw new Error('Runtime credentials must not be reused across purposes.');
  return values;
}

/**
 * Returns a copy of a public request addressed to the app container, with client-supplied
 * forwarding and ingress headers replaced by trusted ones.
 *
 * @param request - The incoming public request.
 * @param origin - The approved public origin, which the request must match.
 * @param secret - The edge secret, sent in the `x-life-ingress` header.
 * @returns The request for `http://container`, with `x-forwarded-host`, `x-forwarded-proto` and
 * `x-life-ingress` set.
 * @throws `Error` if the request's origin is not `origin`.
 */
export function forwardRequest(request: Request, origin: string, secret: string): Request {
  if (new URL(request.url).origin !== origin) throw new Error('Unexpected public origin.');
  const url = new URL(request.url);
  url.protocol = 'http:';
  url.host = 'container';
  const forwarded = new Request(url, request);
  for (const key of [...forwarded.headers.keys()]) {
    if (
      key === 'host' ||
      key === 'forwarded' ||
      key.startsWith('x-forwarded-') ||
      key.startsWith('x-life-') ||
      key === 'x-real-ip' ||
      key === 'cf-connecting-ip'
    )
      forwarded.headers.delete(key);
  }
  forwarded.headers.set('x-forwarded-host', new URL(origin).host);
  forwarded.headers.set('x-forwarded-proto', 'https');
  forwarded.headers.set('x-life-ingress', secret);
  return forwarded;
}
