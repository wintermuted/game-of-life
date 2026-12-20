import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { Client } from 'pg';
import { initializeLogin } from './login.js';
import { verifyIsolation, verifyReadiness } from './checks.js';
import { inspectDatabase } from './inspect.js';

// Only the disposable PostgreSQL CI service runs this file, never the hosted entry point.
/**
 * Creates an unconnected client for the disposable localhost `game_of_life` database.
 *
 * @throws `Error` if `PGHOST` is not `localhost` or `PGDATABASE` is not `game_of_life`.
 */
function fixtureClient(user: string, password: string): Client {
  if (process.env.PGHOST !== 'localhost' || process.env.PGDATABASE !== 'game_of_life') {
    throw new Error('Disposable localhost database fixture required.');
  }
  return new Client({
    host: 'localhost',
    port: 5432,
    database: 'game_of_life',
    user,
    password,
    connectionTimeoutMillis: 5000,
    statement_timeout: 7000,
  });
}

test('disposable PostgreSQL proves guarded LOGIN, SCRAM authentication, migrations and exact runtime privileges', async (): Promise<void> => {
  const adminPassword = process.env.PGPASSWORD ?? '';
  const passwords = {
    admin: adminPassword,
    migration: randomBytes(36).toString('base64url'),
    runtime: randomBytes(36).toString('base64url'),
  };
  const admin = fixtureClient('life_bootstrap', adminPassword);
  const migrator = fixtureClient('life_migrator', passwords.migration);
  const runtime = fixtureClient('life_runtime', passwords.runtime);
  await admin.connect();
  try {
    const role = await admin.query<{ rolsuper: boolean }>(
      'SELECT rolsuper FROM pg_roles WHERE rolname = current_user',
    );
    assert.equal(role.rows[0].rolsuper, false);
    await verifyIsolation(admin, 'life_bootstrap', false);
    assert.deepStrictEqual(await inspectDatabase(admin), {
      roles: 'nologin',
      migrations: 'absent',
    });
    await admin.query('GRANT CREATE ON SCHEMA public TO life_runtime');
    await assert.rejects(initializeLogin(admin, passwords), /isolation failed/);
    assert.equal(
      (await admin.query("SELECT rolcanlogin FROM pg_roles WHERE rolname='life_runtime'")).rows[0]
        .rolcanlogin,
      false,
    );
    await admin.query('REVOKE CREATE ON SCHEMA public FROM life_runtime');
    await admin.query("SET password_encryption = 'md5'");
    await initializeLogin(admin, passwords);
    assert.equal(
      (
        await admin.query<{ cleared: boolean }>(
          `SELECT COALESCE(current_setting('life.login_migration_password', true), '') = ''
            AND COALESCE(current_setting('life.login_runtime_password', true), '') = '' AS cleared`,
        )
      ).rows[0].cleared,
      true,
    );
    assert.equal(
      (await admin.query('SHOW password_encryption')).rows[0].password_encryption,
      'md5',
    );
    assert.deepStrictEqual(await inspectDatabase(admin), {
      roles: 'enabled',
      migrations: 'absent',
    });
    await assert.rejects(initializeLogin(admin, passwords), /isolation failed/);
    await migrator.connect();
    await runtime.connect();
    await verifyIsolation(runtime, 'life_runtime', true);
    await assert.rejects(runtime.query('CREATE TABLE public.forbidden (id integer)'), {
      code: '42501',
    });
    await assert.rejects(runtime.query('CREATE TEMP TABLE forbidden (id integer)'), {
      code: '42501',
    });
    await migrator.query('BEGIN');
    await migrator.query('CREATE TABLE public.schema_migrations (version integer PRIMARY KEY)');
    await migrator.query('GRANT SELECT ON public.schema_migrations TO life_runtime');
    for (const [index, name] of [
      '001-identity.sql',
      '002-boards.sql',
      '003-board-management.sql',
      '004-account-cleanup.sql',
    ].entries()) {
      await migrator.query(
        await readFile(new URL(`../../migrations/${name}`, import.meta.url), 'utf8'),
      );
      await migrator.query('INSERT INTO public.schema_migrations VALUES ($1)', [index + 1]);
    }
    await migrator.query('COMMIT');
    await runtime.query('BEGIN READ ONLY');
    await verifyReadiness(runtime);
    assert.deepStrictEqual(await inspectDatabase(runtime), {
      roles: 'enabled',
      migrations: 'present-unverified',
    });
    assert.deepStrictEqual(await inspectDatabase(admin), {
      roles: 'enabled',
      migrations: 'present-unverified',
    });
    await runtime.query('ROLLBACK');
    await assert.rejects(runtime.query('DELETE FROM public.schema_migrations'), { code: '42501' });
    await migrator.query('GRANT UPDATE ON public.app_users TO life_runtime');
    await assert.rejects(verifyReadiness(runtime), /runtime grants/);
    await migrator.query('REVOKE UPDATE ON public.app_users FROM life_runtime');
    await migrator.query('GRANT MAINTAIN ON public.app_users TO life_runtime');
    await assert.rejects(verifyReadiness(runtime), /runtime grants/);
    await migrator.query('REVOKE MAINTAIN ON public.app_users FROM life_runtime');
    await migrator.query('GRANT SELECT ON public.app_users TO life_runtime WITH GRANT OPTION');
    await assert.rejects(verifyReadiness(runtime), /runtime grants/);
    await migrator.query('REVOKE GRANT OPTION FOR SELECT ON public.app_users FROM life_runtime');
    await migrator.query('GRANT SELECT ON public.app_users TO PUBLIC');
    await assert.rejects(verifyReadiness(runtime), /runtime grants/);
    await migrator.query('REVOKE SELECT ON public.app_users FROM PUBLIC');
    await migrator.query('GRANT UPDATE (subject) ON public.app_users TO life_runtime');
    await assert.rejects(verifyReadiness(runtime), /column grants/);
    await migrator.query('REVOKE UPDATE (subject) ON public.app_users FROM life_runtime');
    await migrator.query('GRANT UPDATE (user_id) ON public.boards TO life_runtime');
    await assert.rejects(verifyReadiness(runtime), /column grants/);
    await migrator.query('REVOKE UPDATE (user_id) ON public.boards FROM life_runtime');
    await migrator.query(
      'GRANT UPDATE (snapshot) ON public.boards TO life_runtime WITH GRANT OPTION',
    );
    await assert.rejects(verifyReadiness(runtime), /column grants/);
    await migrator.query(
      'REVOKE GRANT OPTION FOR UPDATE (snapshot) ON public.boards FROM life_runtime',
    );
    await admin.query('GRANT life_migrator TO life_runtime');
    await assert.rejects(verifyIsolation(runtime, 'life_runtime', true), /isolation failed/);
    await admin.query('REVOKE life_migrator FROM life_runtime');
    await verifyIsolation(runtime, 'life_runtime', true);
    await verifyReadiness(runtime);
  } finally {
    await Promise.all([admin.end(), migrator.end(), runtime.end()]);
  }
});
