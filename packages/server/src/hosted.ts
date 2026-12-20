import { timingSafeEqual } from 'node:crypto';
import type { IncomingMessage } from 'node:http';

/** The settings that only the hosted runtime has. */
export interface HostedRuntime {
  /** The shared secret that the edge proxy sends in the `X-Life-Ingress` header. */
  edgeSecret: string;
  /** The directory of the packaged UI to serve. */
  assets: string;
}

/**
 * Returns whether the server runs in the hosted runtime (`GAME_OF_LIFE_RUNTIME=hosted`).
 *
 * @param env - The environment to read. Defaults to `process.env`.
 * @throws `Error` if `GAME_OF_LIFE_RUNTIME` is set to anything other than `hosted`.
 * @throws `Error` if the hosted runtime has local harness variables, file-based credentials,
 * disabled TLS verification or `PG_TLS` other than `require`.
 */
export function hostedMode(env: NodeJS.ProcessEnv = process.env): boolean {
  if (env.GAME_OF_LIFE_RUNTIME === undefined) return false;
  if (env.GAME_OF_LIFE_RUNTIME !== 'hosted') throw new Error('Unsupported Game of Life runtime.');
  if (
    Object.keys(env).some((key) => key.startsWith('LOCAL_') && env[key] !== undefined) ||
    env.CLIENT_FILE !== undefined ||
    env.PGPASSWORD_FILE !== undefined ||
    env.MIGRATION_PASSWORD_FILE !== undefined ||
    env.GAME_OF_LIFE_CLEANUP_SECRET_FILE !== undefined ||
    env.NODE_TLS_REJECT_UNAUTHORIZED === '0' ||
    env.PG_TLS !== 'require'
  )
    throw new Error('Hosted runtime forbids local transport, file credentials and unverified TLS.');
  return true;
}

/**
 * Returns the hosted runtime's settings from the environment.
 *
 * @param env - The environment to read. Defaults to `process.env`.
 * @returns The settings, or `undefined` when the server doesn't run in the hosted runtime.
 * @throws `Error` if `GAME_OF_LIFE_EDGE_SECRET` is not base64url text encoding at least 32 bytes.
 * @throws `Error` if `GAME_OF_LIFE_ASSETS` is not set.
 */
export function hostedRuntime(env: NodeJS.ProcessEnv = process.env): HostedRuntime | undefined {
  if (!hostedMode(env)) return undefined;
  const edgeSecret = env.GAME_OF_LIFE_EDGE_SECRET ?? '';
  if (!/^[A-Za-z0-9_-]{43,}$/.test(edgeSecret) || Buffer.from(edgeSecret, 'base64url').length < 32)
    throw new Error('Hosted ingress requires a dedicated random 32-byte base64url secret.');
  if (!env.GAME_OF_LIFE_ASSETS)
    throw new Error('Hosted runtime requires its packaged UI directory.');
  return { edgeSecret, assets: env.GAME_OF_LIFE_ASSETS };
}

/**
 * Returns whether a request came through the trusted HTTPS edge proxy for the app's origin.
 *
 * The request must carry the edge secret in `X-Life-Ingress`, the origin's host in
 * `X-Forwarded-Host` and `https` in `X-Forwarded-Proto`.
 */
export function trustedIngress(
  request: IncomingMessage,
  origin: string,
  runtime: HostedRuntime,
): boolean {
  const secret = request.headers['x-life-ingress'];
  const expected = Buffer.from(runtime.edgeSecret);
  const supplied = Buffer.from(typeof secret === 'string' ? secret : '');
  return (
    request.headers['x-forwarded-host'] === new URL(origin).host &&
    request.headers['x-forwarded-proto'] === 'https' &&
    supplied.length === expected.length &&
    timingSafeEqual(supplied, expected)
  );
}
