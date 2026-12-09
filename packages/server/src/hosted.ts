import { timingSafeEqual } from 'node:crypto';
import type { IncomingMessage } from 'node:http';

export interface HostedRuntime {
  edgeSecret: string;
  assets: string;
}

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

export function hostedRuntime(env: NodeJS.ProcessEnv = process.env): HostedRuntime | undefined {
  if (!hostedMode(env)) return undefined;
  const edgeSecret = env.GAME_OF_LIFE_EDGE_SECRET ?? '';
  if (!/^[A-Za-z0-9_-]{43,}$/.test(edgeSecret) || Buffer.from(edgeSecret, 'base64url').length < 32)
    throw new Error('Hosted ingress requires a dedicated random 32-byte base64url secret.');
  if (!env.GAME_OF_LIFE_ASSETS)
    throw new Error('Hosted runtime requires its packaged UI directory.');
  return { edgeSecret, assets: env.GAME_OF_LIFE_ASSETS };
}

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
