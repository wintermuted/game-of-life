import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { Client, type ClientConfig } from 'pg';
import { verifyIsolation, verifyReadiness } from './checks.js';
import { initializeLogin } from './login.js';
import { inspectDatabase } from './inspect.js';

interface Target {
  directHost: string;
  database: string;
}

function targetFromInput(value: unknown): Target {
  if (
    typeof value !== 'object' ||
    value === null ||
    !('directHost' in value) ||
    typeof value.directHost !== 'string' ||
    !/^ep-[a-z0-9-]+\.[a-z0-9.-]+\.aws\.neon\.tech$/.test(value.directHost) ||
    value.directHost.split('.')[0].endsWith('-pooler') ||
    !('database' in value) ||
    value.database !== 'game_of_life'
  ) {
    throw new Error('Only the inventoried direct consumer Neon endpoint is permitted.');
  }
  return { directHost: value.directHost, database: value.database };
}

function connectionOptions(
  host: string,
  database: string,
  user: string,
  password: string,
): ClientConfig {
  if (!password) throw new Error('Missing stage-specific database credential.');
  return {
    host,
    database,
    user,
    password,
    port: 5432,
    ssl: { rejectUnauthorized: true },
    enableChannelBinding: true,
    connectionTimeoutMillis: 5000,
    query_timeout: 10000,
    statement_timeout: 7000,
    lock_timeout: 5000,
    application_name: 'life-hosted-database-ci',
  };
}

function command(program: string, args: string[], env: NodeJS.ProcessEnv): void {
  const result = spawnSync(program, args, {
    env,
    encoding: 'utf8',
    timeout: 120000,
    maxBuffer: 1024 * 1024,
  });
  if (result.error || result.status !== 0) {
    throw new Error(
      'Database subprocess failed; protected output withheld. Completion may be uncertain; reconcile before another dispatch.',
    );
  }
}

async function main(): Promise<void> {
  const operation = process.argv[2];
  if (!['inspect', 'bootstrap', 'initialize-login', 'migrate', 'verify'].includes(operation)) {
    throw new Error('Unknown database lifecycle operation.');
  }
  const target = targetFromInput(JSON.parse(process.env.HOSTED_DATABASE_TARGET ?? 'null'));
  const user =
    operation === 'migrate'
      ? 'life_migrator'
      : operation === 'verify'
        ? 'life_runtime'
        : 'life_bootstrap';
  const password =
    process.env[
      operation === 'migrate'
        ? 'HOSTED_DATABASE_MIGRATION_PASSWORD'
        : operation === 'verify'
          ? 'HOSTED_DATABASE_RUNTIME_PASSWORD'
          : 'HOSTED_DATABASE_ADMIN_PASSWORD'
    ] ?? '';
  const client = new Client(connectionOptions(target.directHost, target.database, user, password));
  client.on('error', (): void => {
    console.error('Database lifecycle connection failed; stop and reconcile before retrying.');
    process.exitCode = 1;
  });
  try {
    await client.connect();
    const identity = await client.query<{ valid: boolean }>(
      `SELECT current_database() = 'game_of_life' AND current_user = $1
        AND (SELECT pg_get_userbyid(datdba) = 'life_bootstrap' FROM pg_database
          WHERE datname = current_database()) AS valid`,
      [user],
    );
    if (identity.rows[0]?.valid !== true) throw new Error('Database/owner identity mismatch.');
    if (operation === 'initialize-login') {
      await initializeLogin(client, {
        admin: password,
        migration: process.env.HOSTED_DATABASE_MIGRATION_PASSWORD ?? '',
        runtime: process.env.HOSTED_DATABASE_RUNTIME_PASSWORD ?? '',
      });
    } else if (operation !== 'bootstrap') {
      await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
      try {
        if (operation === 'inspect') console.log(JSON.stringify(await inspectDatabase(client)));
        else {
          await verifyIsolation(client, user, true);
          if (operation === 'verify') await verifyReadiness(client);
        }
      } finally {
        await client.query('ROLLBACK');
      }
    }
  } finally {
    await client.end();
  }
  if (process.exitCode) throw new Error('Connection failed before the database subprocess.');
  const baseEnv = { PATH: process.env.PATH, HOME: process.env.HOME, LANG: 'C.UTF-8' };
  if (operation === 'bootstrap') {
    command(
      'psql',
      [
        '-X',
        '--no-password',
        '--set',
        'ON_ERROR_STOP=on',
        '--set',
        'consumer_db=game_of_life',
        '--file',
        fileURLToPath(new URL('../../sql/bootstrap-hosted.sql', import.meta.url)),
      ],
      {
        ...baseEnv,
        PGHOST: target.directHost,
        PGDATABASE: target.database,
        PGUSER: user,
        PGPASSWORD: password,
        PGPORT: '5432',
        PGSSLMODE: 'verify-full',
        PGSSLROOTCERT: 'system',
        PGCHANNELBINDING: 'require',
        PGCONNECT_TIMEOUT: '5',
        PGOPTIONS: '-c statement_timeout=7000 -c lock_timeout=5000',
      },
    );
  } else if (operation === 'migrate') {
    command(
      process.execPath,
      ['--import', 'tsx', fileURLToPath(new URL('../../src/migrate.ts', import.meta.url))],
      {
        ...baseEnv,
        GAME_OF_LIFE_RUNTIME: 'hosted',
        PG_TLS: 'require',
        PGHOST: target.directHost,
        PGDATABASE: target.database,
        MIGRATION_USER: user,
        MIGRATION_PASSWORD: password,
      },
    );
  }
  if (process.exitCode) throw new Error('Connection failed during the database operation.');
  if (operation !== 'inspect')
    console.log(
      `Hosted database ${operation} completed; no cross-project or application readiness claim.`,
    );
}

try {
  await main();
} catch {
  console.error(
    'Hosted database operation failed; protected details withheld. Stop for read-only reconciliation; never automatically rerun bootstrap or LOGIN initialization.',
  );
  process.exitCode = 1;
}
