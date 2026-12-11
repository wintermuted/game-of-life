import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { Client } from 'pg';
import { initializeLogin } from './login.js';

interface Statement {
  text: string;
  values: unknown;
}

interface Fixture {
  client: Client;
  statements: Statement[];
  loginStates: unknown[];
}

function fixture(t: TestContext, rejectWrite = false): Fixture {
  const client = new Client();
  const statements: Statement[] = [];
  const loginStates: unknown[] = [];
  t.mock.method(
    client,
    'query',
    async (
      text: unknown,
      values?: unknown,
    ): Promise<{ rows: { database: string; actor: string; safe: boolean }[] }> => {
      assert.ok(typeof text === 'string');
      statements.push({ text, values });
      if (text.includes('SCRAM-SHA-256$')) {
        throw new Error('Neon only supports being given plaintext passwords');
      }
      if (rejectWrite && (/^ALTER ROLE/.test(text) || /^DO /.test(text))) {
        throw new Error('Provider refused password initialization');
      }
      if (text.includes('AS safe')) {
        assert.ok(Array.isArray(values));
        loginStates.push(values[0]);
      }
      return {
        rows: [{ database: 'game_of_life', actor: 'life_bootstrap', safe: true }],
      };
    },
  );
  return { client, statements, loginStates };
}

const passwords = {
  admin: 'disposable-existing-admin',
  migration: 'migration_'.repeat(5),
  runtime: 'runtime-'.repeat(6),
};

test('Neon LOGIN binds passwords without verifiers or plaintext in submitted SQL', async (t): Promise<void> => {
  const { client, statements, loginStates } = fixture(t);
  await initializeLogin(client, passwords);
  assert.deepStrictEqual(loginStates, [false, true]);
  assert.deepStrictEqual(
    statements
      .filter(({ values }) => Array.isArray(values) && values.includes(passwords.migration))
      .map(({ values }) => values),
    [[passwords.migration, passwords.runtime]],
  );
  const sql = statements.map(({ text }) => text).join('\n');
  for (const password of Object.values(passwords)) assert.equal(sql.includes(password), false);
  assert.match(sql, /SET LOCAL password_encryption = 'scram-sha-256'/);
  assert.equal(statements.at(-1)?.text, 'COMMIT');
});

test('provider password rejection rolls back instead of committing or retrying', async (t): Promise<void> => {
  const { client, statements, loginStates } = fixture(t, true);
  await assert.rejects(initializeLogin(client, passwords), /Provider refused/);
  assert.deepStrictEqual(loginStates, [false]);
  assert.equal(statements.at(-1)?.text, 'ROLLBACK');
  assert.equal(
    statements.some(({ text }) => text === 'COMMIT'),
    false,
  );
  assert.equal(statements.filter(({ text }) => /^ALTER ROLE|^DO /.test(text)).length, 1);
});

test('invalid LOGIN credentials fail before any SQL runs', async (t): Promise<void> => {
  const { client, statements } = fixture(t);
  await assert.rejects(
    initializeLogin(client, { ...passwords, runtime: "'; ALTER ROLE life_runtime SUPERUSER;--" }),
    /vault-generated/,
  );
  assert.deepStrictEqual(statements, []);
});
