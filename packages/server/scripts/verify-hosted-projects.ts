import type { ClientConfig } from 'pg';
import { verifyCrossProjectIsolation } from '../src/cross-project-isolation.js';

/**
 * Returns `pg` client options for a project's runtime role, from the `{prefix}_PGHOST` and
 * `{prefix}_PGPASSWORD` environment variables.
 *
 * `CONSUMER` connects as `life_runtime` to `game_of_life`, and `IDENTITY` as `identity_runtime`
 * to `identity`, over verified TLS with channel binding.
 *
 * @throws `Error` if the host is not a direct Neon endpoint or the password is empty.
 */
function configuration(prefix: 'CONSUMER' | 'IDENTITY'): ClientConfig {
  const host = process.env[`${prefix}_PGHOST`] ?? '';
  const password = process.env[`${prefix}_PGPASSWORD`] ?? '';
  if (!/^[a-z0-9.-]+\.neon\.tech$/.test(host) || host.includes('-pooler.') || !password)
    throw new Error('Supply protected direct Neon endpoints and independent runtime passwords.');
  return {
    host,
    port: 5432,
    database: prefix === 'CONSUMER' ? 'game_of_life' : 'identity',
    user: prefix === 'CONSUMER' ? 'life_runtime' : 'identity_runtime',
    password,
    ssl: { rejectUnauthorized: true },
    enableChannelBinding: true,
    connectionTimeoutMillis: 10000,
    statement_timeout: 7000,
    query_timeout: 8000,
  };
}

await verifyCrossProjectIsolation(configuration('CONSUMER'), configuration('IDENTITY'));
console.log(
  'Own-project access and bidirectional foreign-project authentication rejection passed.',
);
