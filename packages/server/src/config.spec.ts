import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validateSettings, settings, pool, type Settings } from './config.js';

test('configuration requires canonical HTTPS and distinct cookie hosts outside the explicit local harness', (): void => {
  const old = process.env.LOCAL_IDENTITY_TEST;
  delete process.env.LOCAL_IDENTITY_TEST;
  const base: Settings = {
    app: 'a',
    origin: 'https://a.example.com',
    issuer: 'https://identity.example.com/api/auth',
    clientId: 'client-a',
    clientSecret: 'fixture-only',
    storageSecret: 'x'.repeat(48),
  };
  try {
    assert.deepStrictEqual(validateSettings(base), base);
    for (const origin of [
      'http://a.example.com',
      'https://a.example.com/',
      'https://identity.example.com:4443',
    ]) {
      assert.throws((): void => {
        validateSettings({ ...base, origin });
      });
    }
    assert.throws((): void => {
      validateSettings({ ...base, issuer: base.issuer + '?untrusted=1' });
    });
    process.env.LOCAL_IDENTITY_TEST = '1';
    const local = {
      ...base,
      origin: 'http://app-a.localhost:3001',
      issuer: 'http://localhost:3000/api/auth',
    };
    assert.deepStrictEqual(validateSettings(local), local);
    assert.throws((): void => {
      validateSettings({ ...local, origin: 'http://app-b.localhost:3001' });
    });
  } finally {
    if (old === undefined) delete process.env.LOCAL_IDENTITY_TEST;
    else process.env.LOCAL_IDENTITY_TEST = old;
  }
});

test('hosted settings and TLS pool use managed secrets with separate least-privilege roles', async (): Promise<void> => {
  const values: Record<string, string | undefined> = {
    ...Object.fromEntries(
      Object.keys(process.env)
        .filter((key) => key.startsWith('LOCAL_'))
        .map((key) => [key, undefined]),
    ),
    GAME_OF_LIFE_RUNTIME: 'hosted',
    PG_TLS: 'require',
    GAME_OF_LIFE_ORIGIN: 'https://life.example.test',
    GAME_OF_LIFE_ISSUER: 'https://identity.example.test/api/auth',
    GAME_OF_LIFE_CLIENT_ID: 'enrolled-client',
    GAME_OF_LIFE_CLIENT_SECRET: 'client-fixture',
    GAME_OF_LIFE_STORAGE_SECRET: 's'.repeat(43),
    PGHOST: 'pooled.example.test',
    PGDATABASE: 'life',
    PGUSER: 'life_runtime',
    PGPASSWORD: 'runtime-fixture',
    MIGRATION_USER: undefined,
    MIGRATION_PASSWORD: undefined,
    CLIENT_FILE: undefined,
    PGPASSWORD_FILE: undefined,
    MIGRATION_PASSWORD_FILE: undefined,
    GAME_OF_LIFE_CLEANUP_SECRET_FILE: undefined,
    NODE_TLS_REJECT_UNAUTHORIZED: undefined,
  };
  const previous = Object.fromEntries(Object.keys(values).map((key) => [key, process.env[key]]));
  try {
    for (const [key, value] of Object.entries(values)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    assert.equal((await settings()).app, 'game-of-life');
    const database = pool();
    assert.equal(database.options.max, 5);
    assert.deepStrictEqual(database.options.ssl, { rejectUnauthorized: true });
    assert.equal(database.options.enableChannelBinding, true);
    assert.equal(database.options.password, 'runtime-fixture');
    await database.end();
    process.env.MIGRATION_PASSWORD = 'must-not-reach-runtime';
    assert.throws(() => pool());
    process.env.MIGRATION_USER = 'life_migrator';
    const migration = pool(true);
    assert.equal(migration.options.user, 'life_migrator');
    assert.equal(migration.options.password, 'must-not-reach-runtime');
    await migration.end();
    process.env.PG_TLS = 'disable';
    assert.throws(() => pool(true));
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});
