import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { Pool, type PoolConfig } from 'pg';

export interface Settings {
  app: string;
  origin: string;
  issuer: string;
  clientId: string;
  clientSecret: string;
  storageSecret: string;
}

export function validateSettings(value: Settings): Settings {
  const origin = new URL(value.origin);
  const issuer = new URL(value.issuer);
  const local = process.env.LOCAL_IDENTITY_TEST === '1';
  if (
    !['a', 'b'].includes(value.app) ||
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

export async function settings(): Promise<Settings> {
  return validateSettings(
    JSON.parse(await readFile(process.env.CLIENT_FILE ?? '/clients/client.json', 'utf8')),
  );
}

export function digest(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

export function pool(migration = false): Pool {
  const passwordFile = process.env[migration ? 'MIGRATION_PASSWORD_FILE' : 'PGPASSWORD_FILE'];
  if (!passwordFile) throw new Error('A separate database password file is required.');
  const options: PoolConfig = {
    host: process.env.PGHOST,
    port: Number(process.env.PGPORT ?? 5432),
    database: process.env.PGDATABASE,
    user: migration ? process.env.MIGRATION_USER : process.env.PGUSER,
    password: async (): Promise<string> => (await readFile(passwordFile, 'utf8')).trim(),
    max: 8,
    connectionTimeoutMillis: 5000,
    idleTimeoutMillis: 10000,
    query_timeout: 8000,
    statement_timeout: 7000,
  };
  if (!options.host || !options.database || !options.user)
    throw new Error('Database configuration missing.');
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
