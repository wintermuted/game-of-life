import { readFile } from 'node:fs/promises';
import { pool } from './config.js';

const database = pool(true);
const connection = await database.connect();
try {
  await connection.query('BEGIN');
  await connection.query("SELECT pg_advisory_xact_lock(hashtextextended('life-migrations', 0))");
  await connection.query(
    'CREATE TABLE IF NOT EXISTS schema_migrations (version integer PRIMARY KEY)',
  );
  await connection.query('GRANT SELECT ON schema_migrations TO life_runtime');
  for (const [version, file] of [
    [1, '001-identity.sql'],
    [2, '002-boards.sql'],
    [3, '003-board-management.sql'],
    [4, '004-account-cleanup.sql'],
  ] as const) {
    const result = await connection.query(
      'SELECT version FROM schema_migrations WHERE version=$1',
      [version],
    );
    if (result.rowCount) continue;
    await connection.query(
      await readFile(new URL(`../migrations/${file}`, import.meta.url), 'utf8'),
    );
    await connection.query('INSERT INTO schema_migrations VALUES ($1)', [version]);
  }
  await connection.query('COMMIT');
  console.log('BFF migrations 1-4 ready.');
} catch (error) {
  await connection.query('ROLLBACK');
  throw error;
} finally {
  connection.release();
  await database.end();
}
