import type { Client } from 'pg';
import { verifyIsolation } from './checks.js';
import { validatePasswords, type LoginPasswords } from './credentials.js';

/**
 * Enables `LOGIN` with new SCRAM passwords on `life_migrator` and `life_runtime`, in one
 * transaction under the migrations advisory lock.
 *
 * Isolation is checked before and after the change, and the transaction is rolled back on any
 * failure. Fails if the roles already have `LOGIN`, so it is not safe to call twice.
 *
 * @param client - A client connected as `life_bootstrap`.
 * @param passwords - The admin password and the new role passwords.
 * @throws `Error` if the passwords are invalid or an isolation check fails.
 */
export async function initializeLogin(client: Client, passwords: LoginPasswords): Promise<void> {
  validatePasswords(passwords);
  await client.query('BEGIN');
  try {
    await client.query("SELECT pg_advisory_xact_lock(hashtextextended('life-migrations', 0))");
    await verifyIsolation(client, 'life_bootstrap', false);
    // Neon requires plaintext passwords; bind them instead of embedding them in submitted SQL.
    await client.query("SET LOCAL password_encryption = 'scram-sha-256'");
    await client.query(
      `SELECT set_config('life.login_migration_password', $1, true) IS NOT NULL
        AND set_config('life.login_runtime_password', $2, true) IS NOT NULL`,
      [passwords.migration, passwords.runtime],
    );
    await client.query(
      `DO $login$
      BEGIN
        EXECUTE format('ALTER ROLE life_migrator LOGIN PASSWORD %L',
          current_setting('life.login_migration_password'));
        EXECUTE format('ALTER ROLE life_runtime LOGIN PASSWORD %L',
          current_setting('life.login_runtime_password'));
      END;
      $login$`,
    );
    await verifyIsolation(client, 'life_bootstrap', true);
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
}
