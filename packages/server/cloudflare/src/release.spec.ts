import assert from 'node:assert/strict';
import { test } from 'node:test';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { existsSync, mkdtempSync, readFileSync, rmdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { verifyHosted } from '../../scripts/verify-hosted.js';
import {
  knownAccount,
  approvedIssuer,
  approvedOrigin,
  workerName,
  releaseInputs,
  releaseSecrets,
  releaseConfiguration,
} from './release.js';

function fixture(): { accountId: string; workerName: string; life: Record<string, string> } {
  return {
    accountId: knownAccount,
    workerName,
    life: {
      GAME_OF_LIFE_ORIGIN: approvedOrigin,
      GAME_OF_LIFE_ISSUER: approvedIssuer,
      GAME_OF_LIFE_CLIENT_ID: 'issued-test-client',
      PGUSER: 'life_runtime',
      PGHOST: 'ep-example-pooler.us-west-2.aws.neon.tech',
      PGDATABASE: 'game_of_life',
    },
  };
}
const secrets = {
  GAME_OF_LIFE_CLIENT_SECRET: 'test-client-credential',
  GAME_OF_LIFE_STORAGE_SECRET: 's'.repeat(43),
  GAME_OF_LIFE_EDGE_SECRET: 'e'.repeat(43),
  GAME_OF_LIFE_CLEANUP_SECRET: 'c'.repeat(43),
  PGPASSWORD: 'test-db-credential',
};

test('release config pins the selected consumer target and keeps credentials out of public configuration', (): void => {
  const input = releaseInputs(fixture());
  const config = releaseConfiguration(input, releaseSecrets(secrets), 'source.run.1', {
    main: 'src/index.ts',
    workers_dev: false,
  });
  assert.equal(config.account_id, knownAccount);
  assert.equal(config.name, workerName);
  assert.equal(config.workers_dev, true);
  assert.deepStrictEqual(config.vars, { CONFIG_REVISION: 'source.run.1', LIFE_CONFIG: input.life });
  for (const secret of Object.values(secrets)) assert.ok(!JSON.stringify(config).includes(secret));
});

test('release inputs reject account/origin drift, foreign credentials and provider database reuse', (): void => {
  for (const override of [
    { accountId: 'b'.repeat(32) },
    { workerName: 'other-worker' },
    { revision: 'unexpected' },
  ])
    assert.throws(() => releaseInputs({ ...fixture(), ...override }));
  for (const [key, value] of [
    ['GAME_OF_LIFE_ORIGIN', 'https://other.wintermuted.workers.dev'],
    ['GAME_OF_LIFE_ISSUER', 'https://other.workers.dev/api/auth'],
    ['PGHOST', 'ep-example.us-west-2.aws.neon.tech'],
    ['PGDATABASE', 'identity'],
    ['PGDATABASE', 'postgres'],
  ]) {
    const input = fixture();
    input.life[key] = value;
    assert.throws(() => releaseInputs(input));
  }
  for (const key of ['MIGRATION_PASSWORD', 'CLOUDFLARE_API_TOKEN']) {
    assert.throws(() => releaseSecrets({ ...secrets, [key]: 'must-not-forward' }));
    const input = fixture();
    input.life[key] = 'must-not-forward';
    assert.throws(() => releaseConfiguration(input, secrets, 'test', {}));
  }
  assert.throws(() => releaseSecrets({ ...secrets, PGPASSWORD: '' }));
  assert.throws(() =>
    releaseConfiguration(
      fixture(),
      { ...secrets, GAME_OF_LIFE_EDGE_SECRET: secrets.GAME_OF_LIFE_STORAGE_SECRET },
      'test',
      {},
    ),
  );
});

test('deployment entry points refuse local execution before reading inputs or invoking Wrangler', (): void => {
  for (const name of ['prepare-hosted.ts', 'deploy-hosted.ts']) {
    const result = spawnSync(
      process.execPath,
      ['--import', 'tsx', fileURLToPath(new URL(`../../scripts/${name}`, import.meta.url))],
      {
        env: { ...process.env, GITHUB_ACTIONS: 'false' },
        encoding: 'utf8',
      },
    );
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /CI preparation requires|protected master CI release runner/);
  }
});

test('approved preparation writes only public config and an exclusive private secret file, with no deployment', (): void => {
  const generated = new URL('../wrangler.generated.json', import.meta.url);
  assert.ok(!existsSync(generated), 'Refusing to overwrite an existing operator configuration.');
  const directory = mkdtempSync(join(tmpdir(), 'life-release-test-'));
  const environment = {
    ...process.env,
    GITHUB_ACTIONS: 'true',
    GITHUB_REF: 'refs/heads/master',
    GITHUB_EVENT_NAME: 'workflow_dispatch',
    GITHUB_SHA: 'a'.repeat(40),
    GITHUB_RUN_ID: '12345',
    GITHUB_RUN_ATTEMPT: '2',
    RUNNER_TEMP: directory,
    HOSTED_APPROVAL_REFERENCE: 'test-approval',
    REQUESTED_APPROVAL_REFERENCE: 'test-approval',
    MIGRATION_VERIFIED: 'true',
    HOSTED_INPUTS_JSON: JSON.stringify(fixture()),
    HOSTED_RUNTIME_SECRETS: JSON.stringify(secrets),
  };
  const command = [
    '--import',
    'tsx',
    fileURLToPath(new URL('../../scripts/prepare-hosted.ts', import.meta.url)),
  ];
  try {
    for (const override of [
      { REQUESTED_APPROVAL_REFERENCE: 'mismatch' },
      { MIGRATION_VERIFIED: 'false' },
      { HOSTED_APPROVAL_REFERENCE: '', REQUESTED_APPROVAL_REFERENCE: '' },
      { GITHUB_REF: 'refs/heads/another-branch' },
    ]) {
      const denied = spawnSync(process.execPath, command, {
        env: { ...environment, ...override },
        encoding: 'utf8',
      });
      assert.notEqual(denied.status, 0);
      assert.match(denied.stderr, /CI preparation requires/);
      assert.ok(!existsSync(generated));
    }
    const prepared = spawnSync(process.execPath, command, { env: environment, encoding: 'utf8' });
    assert.equal(prepared.status, 0, prepared.stderr);
    const config = JSON.parse(readFileSync(generated, 'utf8'));
    assert.equal(config.vars.CONFIG_REVISION, `${'a'.repeat(40)}.12345.2`);
    const privateFile = join(directory, 'life-runtime-secrets.json');
    assert.deepStrictEqual(JSON.parse(readFileSync(privateFile, 'utf8')), secrets);
    if (process.platform !== 'win32') assert.equal(statSync(privateFile).mode & 0o777, 0o600);
    const publicContent = readFileSync(generated, 'utf8');
    for (const secret of Object.values(secrets)) assert.ok(!publicContent.includes(secret));
    assert.match(prepared.stdout, /no resource creation or deployment/);
    const repeated = spawnSync(process.execPath, command, { env: environment, encoding: 'utf8' });
    assert.notEqual(repeated.status, 0);
    assert.deepStrictEqual(JSON.parse(readFileSync(privateFile, 'utf8')), secrets);
  } finally {
    rmSync(generated, { force: true });
    rmSync(join(directory, 'life-runtime-secrets.json'), { force: true });
    rmdirSync(directory);
  }
});

test('anonymous readiness pins GET origins, rejects public health and checks the CSRF cookie itself', async (): Promise<void> => {
  function fetcher(insecureCookie = false, publicHealth = false): typeof fetch {
    return async (input, options): Promise<Response> => {
      assert.equal(options?.redirect, 'error');
      assert.equal(options?.method, undefined);
      assert.equal(options?.body, undefined);
      const url = new URL(String(input));
      assert.equal(url.origin, approvedOrigin);
      if (url.pathname === '/api/session') {
        const headers = new Headers({ 'Content-Type': 'application/json' });
        headers.append(
          'Set-Cookie',
          '__Host-life_session=; Path=/; HttpOnly; SameSite=Lax; Secure',
        );
        headers.append(
          'Set-Cookie',
          `__Host-life_csrf=test; Path=/; HttpOnly; SameSite=Lax${insecureCookie ? '' : '; Secure'}`,
        );
        return Response.json({ authenticated: false, csrf: 'test' }, { status: 401, headers });
      }
      if (url.pathname === '/health' || url.pathname === '/.env')
        return new Response(null, {
          status: publicHealth && url.pathname === '/health' ? 200 : 404,
        });
      return new Response('<html></html>', {
        headers: {
          'Content-Type': 'text/html',
          'Cache-Control': 'no-store',
          'Strict-Transport-Security': 'max-age=31536000',
        },
      });
    };
  }
  await verifyHosted(fetcher());
  await assert.rejects(verifyHosted(fetcher(true)));
  await assert.rejects(verifyHosted(fetcher(false, true)));
});
