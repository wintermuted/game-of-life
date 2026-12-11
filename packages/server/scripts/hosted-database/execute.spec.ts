import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

test('database executable rejects local and pooled endpoints even with local transport flags', (): void => {
  for (const host of [
    'localhost',
    'ep-foreign-pooler.us-west-2.aws.neon.tech',
    'attacker.example',
  ]) {
    const result = spawnSync(
      process.execPath,
      ['--import', 'tsx', fileURLToPath(new URL('./execute.ts', import.meta.url)), 'bootstrap'],
      {
        env: {
          PATH: process.env.PATH,
          SystemRoot: process.env.SystemRoot,
          HOSTED_DATABASE_TARGET: JSON.stringify({ database: 'game_of_life', directHost: host }),
          HOSTED_DATABASE_ADMIN_PASSWORD: 'do-not-echo-this-password',
          LOCAL_IDENTITY_TEST: '1',
          PG_TLS: 'disable',
        },
        encoding: 'utf8',
        timeout: 15000,
      },
    );
    assert.equal(result.status, 1);
    assert.match(result.stderr, /protected details withheld/);
    assert.equal(`${result.stdout}${result.stderr}`.includes('do-not-echo-this-password'), false);
    assert.equal(`${result.stdout}${result.stderr}`.includes(host), false);
  }
});
