import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { Pool, type PoolConfig } from 'pg';
import { hostedMode } from './hosted.js';

/** The BFF's configuration as an OIDC client of the identity provider. */
export interface Settings {
  /** The app's name: `game-of-life` when hosted, or `a` or `b` in the local harness. */
  app: string;
  /** The app's public origin, with no path. */
  origin: string;
  /** The identity provider's issuer URL: its origin, on another host, followed by `/api/auth`. */
  issuer: string;
  /** The app's OIDC client ID. */
  clientId: string;
  /** The app's OIDC client secret. */
  clientSecret: string;
  /** The secret that keys session encryption and account bindings, at least 43 characters. */
  storageSecret: string;
}

/**
 * Checks that settings are safe to run with.
 *
 * Plain HTTP is only allowed in the local identity harness (`LOCAL_IDENTITY_TEST=1`), where the
 * origin must be `http://app-<app>.localhost` and the issuer must be on `http://localhost`.
 *
 * @returns The same settings.
 * @throws `Error` if any setting is missing or invalid for the current runtime.
 */
export function validateSettings(value: Settings): Settings {
  const origin = new URL(value.origin);
  const issuer = new URL(value.issuer);
  const hosted = hostedMode();
  const local = process.env.LOCAL_IDENTITY_TEST === '1';
  if (
    !(hosted ? value.app === 'game-of-life' : ['a', 'b'].includes(value.app)) ||
    origin.username ||
    origin.password ||
    value.origin !== origin.origin ||
    issuer.href !== `${issuer.origin}/api/auth` ||
    origin.hostname === issuer.hostname ||
    issuer.username ||
    issuer.password ||
    !value.clientId ||
    !value.clientSecret ||
    value.storageSecret.length < 43 ||
    (local
      ? origin.protocol !== 'http:' ||
        origin.hostname !== `app-${value.app}.localhost` ||
        issuer.protocol !== 'http:' ||
        issuer.hostname !== 'localhost'
      : origin.protocol !== 'https:' || issuer.protocol !== 'https:')
  ) {
    throw new Error('Invalid BFF configuration; HTTP is restricted to the explicit local harness.');
  }
  return value;
}

/**
 * Loads and validates the BFF's settings.
 *
 * The hosted runtime reads them from `GAME_OF_LIFE_*` environment variables. Otherwise they are
 * read from the JSON file named by `CLIENT_FILE`, which defaults to `/clients/client.json`.
 *
 * @throws `Error` if the settings are invalid.
 */
export async function settings(): Promise<Settings> {
  if (hostedMode()) {
    return validateSettings({
      app: 'game-of-life',
      origin: process.env.GAME_OF_LIFE_ORIGIN ?? '',
      issuer: process.env.GAME_OF_LIFE_ISSUER ?? '',
      clientId: process.env.GAME_OF_LIFE_CLIENT_ID ?? '',
      clientSecret: process.env.GAME_OF_LIFE_CLIENT_SECRET ?? '',
      storageSecret: process.env.GAME_OF_LIFE_STORAGE_SECRET ?? '',
    });
  }
  return validateSettings(
    JSON.parse(await readFile(process.env.CLIENT_FILE ?? '/clients/client.json', 'utf8')),
  );
}

/** Returns the SHA-256 hash of a string as hex, used to store tokens and IDs without the value. */
export function digest(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

/**
 * Creates a PostgreSQL connection pool from the `PG*` environment variables.
 *
 * The hosted runtime reads the password from `PGPASSWORD` or `MIGRATION_PASSWORD`; otherwise it is
 * read from the file named by `PGPASSWORD_FILE` or `MIGRATION_PASSWORD_FILE` on each connection.
 * Verified TLS (`PG_TLS=require`) is required except for the local harness's container databases.
 *
 * @param migration - Whether to connect as the migration user instead of the runtime user.
 * Defaults to `false`.
 * @throws `Error` if the credentials, host, database, user, port or TLS mode are missing or
 * invalid.
 * @throws `Error` if hosted runtime and migration credentials are mixed.
 */
export function pool(migration = false): Pool {
  const hosted = hostedMode();
  const passwordFile = process.env[migration ? 'MIGRATION_PASSWORD_FILE' : 'PGPASSWORD_FILE'];
  const password = process.env[migration ? 'MIGRATION_PASSWORD' : 'PGPASSWORD'];
  if (hosted ? !password : !passwordFile)
    throw new Error('A separate database credential is required.');
  const options: PoolConfig = {
    host: process.env.PGHOST,
    port: Number(process.env.PGPORT ?? 5432),
    database: process.env.PGDATABASE,
    user: migration ? process.env.MIGRATION_USER : process.env.PGUSER,
    password: hosted
      ? password
      : async (): Promise<string> => {
          if (!passwordFile) throw new Error('Database password file missing.');
          return (await readFile(passwordFile, 'utf8')).trim();
        },
    max: hosted ? 5 : 8,
    enableChannelBinding: hosted,
    connectionTimeoutMillis: 5000,
    idleTimeoutMillis: 10000,
    query_timeout: 8000,
    statement_timeout: 7000,
  };
  if (!options.host || !options.database || !options.user)
    throw new Error('Database configuration missing.');
  if (
    hosted &&
    (options.user !== (migration ? 'life_migrator' : 'life_runtime') ||
      (!migration && (process.env.MIGRATION_PASSWORD || process.env.MIGRATION_USER)))
  )
    throw new Error('Hosted runtime and migration database credentials must remain separate.');
  if (
    !Number.isInteger(options.port) ||
    Number(options.port) < 1 ||
    Number(options.port) > 65535 ||
    (process.env.PG_TLS !== undefined && !['require', 'disable'].includes(process.env.PG_TLS))
  ) {
    throw new Error('Invalid PostgreSQL port or TLS mode.');
  }
  if (process.env.PG_TLS === 'require') {
    options.ssl = { rejectUnauthorized: true };
  } else if (process.env.LOCAL_IDENTITY_TEST !== '1' || !/^bff-postgres-[ab]$/.test(options.host)) {
    throw new Error(
      'Verified database TLS is mandatory outside the private local container network.',
    );
  }
  const database = new Pool(options);
  database.on('error', (): void => {
    console.error('Idle PostgreSQL connection failed.');
  });
  return database;
}
