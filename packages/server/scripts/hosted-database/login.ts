import type { Client } from 'pg';
import { verifyIsolation } from './checks.js';
import { scramVerifier, validatePasswords, type LoginPasswords } from './credentials.js';

export async function initializeLogin(client: Client, passwords: LoginPasswords): Promise<void> {
  validatePasswords(passwords);
  await client.query('BEGIN');
  try {
    await client.query("SELECT pg_advisory_xact_lock(hashtextextended('life-migrations', 0))");
    await verifyIsolation(client, 'life_bootstrap', false);
    // Send only SCRAM verifiers, never plaintext credentials in SQL or server statement logs.
    await client.query(
      `ALTER ROLE life_migrator LOGIN PASSWORD '${scramVerifier(passwords.migration)}'`,
    );
    await client.query(
      `ALTER ROLE life_runtime LOGIN PASSWORD '${scramVerifier(passwords.runtime)}'`,
    );
    await verifyIsolation(client, 'life_bootstrap', true);
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
}
