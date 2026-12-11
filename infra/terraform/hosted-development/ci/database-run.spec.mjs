import assert from 'node:assert/strict';
import childProcess from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { targetDigest, workflowPath } from '../database/guards.mjs';
import { infrastructureRun, inventoryFixture, source, stateFixture } from './database-fixture.mjs';

test('real database entry point keeps preflight read-only, binds mutations and isolates credential scopes', async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'life-database-fixture-'));
  const evidenceDirectory = join(root, 'hosted-database-evidence');
  const evidencePath = join(evidenceDirectory, 'evidence.json');
  const savedEnv = { ...process.env };
  const savedArgv = [...process.argv];
  const savedExitCode = process.exitCode;
  const state = Buffer.from(JSON.stringify(stateFixture()));
  const calls = [];
  const messages = [];
  const logs = [];
  let failedRead = false;
  let failedDatabase = false;
  let inspectionOutput = '{"roles":"nologin","migrations":"absent"}';
  let authority = source;
  let digest;
  let target;
  let sequence = 0;
  t.mock.method(console, 'error', (message) => messages.push(message));
  t.mock.method(console, 'log', (message) => logs.push(message));
  t.mock.method(globalThis, 'fetch', async (input, options) => {
    const url = new URL(input);
    assert.equal(options.redirect, 'error');
    let response;
    if (url.hostname === 'api.github.com') {
      if (url.pathname === '/users/operator') response = { type: 'User', login: 'operator' };
      else if (url.pathname.endsWith('/collaborators/operator/permission'))
        response = { permission: 'write' };
      else if (url.pathname.endsWith('/git/ref/heads/master'))
        response = { object: { sha: authority } };
      else if (url.pathname.endsWith('/actions/runs/100')) response = infrastructureRun;
      else assert.fail(`Unexpected GitHub path ${url.pathname}`);
    } else {
      assert.equal(url.hostname, 'console.neon.tech');
      const fixture = inventoryFixture();
      if (url.pathname.includes('/organizations/')) response = fixture.organization;
      else if (url.pathname === '/api/v2/projects') response = { projects: fixture.projects };
      else if (url.pathname.endsWith('/branches')) response = { branches: fixture.branches };
      else if (url.pathname.endsWith('/endpoints')) response = { endpoints: fixture.endpoints };
      else if (url.pathname.endsWith('/databases')) response = { databases: fixture.databases };
      else assert.fail(`Unexpected Neon path ${url.pathname}`);
    }
    return { ok: true, json: async () => response };
  });
  t.mock.method(childProcess, 'spawnSync', (program, args, options) => {
    calls.push({ program, args, env: options.env });
    if (program === 'aws') {
      assert.ok(args.includes('get-object'));
      assert.equal(args.includes('put-object'), false);
      if (failedRead) return { status: 1, stderr: 'raw protected R2 failure' };
      writeFileSync(args.at(-1), state);
    } else {
      assert.equal(program, process.execPath);
      assert.equal(args[2], 'packages/server/scripts/hosted-database/execute.ts');
      for (const name of [
        'GH_TOKEN',
        'AWS_SECRET_ACCESS_KEY',
        'NEON_API_KEY',
        'NODE_OPTIONS',
        'NODE_TLS_REJECT_UNAUTHORIZED',
        'LOCAL_IDENTITY_TEST',
        'PGOPTIONS',
        'HOSTED_RUNTIME_SECRETS',
      ]) {
        assert.equal(options.env[name], undefined, name);
      }
      if (failedDatabase)
        return { status: 1, stderr: 'protected database password must not escape' };
      if (args.at(-1) === 'inspect') return { status: 0, stdout: inspectionOutput };
    }
    return { status: 0, stdout: 'protected subprocess output must not escape', stderr: '' };
  });
  syncBuiltinESMExports();

  async function dispatch(stage, operation, extra = {}) {
    sequence++;
    const loggedBefore = logs.length;
    const output = join(root, `output-${sequence}`);
    const summary = join(root, `summary-${sequence}`);
    const event = join(root, 'event.json');
    Object.assign(process.env, {
      GITHUB_ACTIONS: 'true',
      GITHUB_EVENT_NAME: 'workflow_dispatch',
      GITHUB_REPOSITORY: 'wintermuted/game-of-life',
      GITHUB_REF: 'refs/heads/master',
      GITHUB_WORKFLOW_REF: `wintermuted/game-of-life/${workflowPath}@refs/heads/master`,
      GITHUB_SHA: source,
      GITHUB_WORKFLOW_SHA: source,
      GITHUB_RUN_ATTEMPT: '1',
      GITHUB_RUN_ID: '101',
      GITHUB_ACTOR: 'operator',
      GITHUB_TRIGGERING_ACTOR: 'operator',
      GITHUB_EVENT_PATH: event,
      GITHUB_OUTPUT: output,
      GITHUB_STEP_SUMMARY: summary,
      RUNNER_TEMP: root,
      GH_TOKEN: 'protected-github',
      NEON_API_KEY: 'protected-neon',
      NEON_ORG_ID: 'org-test',
      AWS_ACCESS_KEY_ID: 'protected-access',
      AWS_SECRET_ACCESS_KEY: 'protected-r2',
      HOSTED_DATABASE_APPROVAL_REFERENCE: 'approved-db',
      HOSTED_DATABASE_TARGET: JSON.stringify(target),
      HOSTED_DATABASE_ADMIN_PASSWORD: 'protected-admin',
      HOSTED_DATABASE_MIGRATION_PASSWORD: 'protected-migrator',
      HOSTED_DATABASE_RUNTIME_PASSWORD: 'protected-runtime',
      LOCAL_IDENTITY_TEST: '1',
      PGOPTIONS: 'untrusted-options',
    });
    writeFileSync(
      event,
      JSON.stringify({
        inputs: {
          operation,
          source_sha: source,
          infrastructure_run_id: '100',
          confirmation: operation.toUpperCase(),
          ...(operation === 'preflight'
            ? {}
            : { target_sha256: digest, approval_reference: 'approved-db' }),
          ...extra,
        },
      }),
    );
    process.argv = [process.execPath, 'run.mjs', stage];
    process.exitCode = 0;
    await import(`../database/run.mjs?fixture=${sequence}`);
    return { output, summary, code: process.exitCode, logs: logs.slice(loggedBefore) };
  }

  try {
    const preflight = await dispatch('inventory', 'preflight');
    assert.equal(preflight.code, 0);
    assert.equal(calls.filter((call) => call.program !== 'aws').length, 0);
    const outputs = readFileSync(preflight.output, 'utf8');
    target = JSON.parse(
      outputs
        .split('\n')
        .find((line) => line.startsWith('target='))
        .slice(7),
    );
    digest = outputs
      .split('\n')
      .find((line) => line.startsWith('target_sha256='))
      .slice(14);
    assert.match(digest, /^[a-f0-9]{64}$/);
    assert.deepStrictEqual(preflight.logs, [`Target SHA-256: ${digest}`]);
    assert.equal(outputs.includes('password'), false);
    assert.match(readFileSync(preflight.summary, 'utf8'), /No database connection/);
    assert.equal(existsSync(evidencePath), false);
    assert.equal(
      readdirSync(root).some((name) => name.startsWith('life-db-inventory-')),
      false,
    );
    const expected = {
      inspect: ['HOSTED_DATABASE_ADMIN_PASSWORD'],
      bootstrap: ['HOSTED_DATABASE_ADMIN_PASSWORD'],
      'initialize-login': [
        'HOSTED_DATABASE_ADMIN_PASSWORD',
        'HOSTED_DATABASE_MIGRATION_PASSWORD',
        'HOSTED_DATABASE_RUNTIME_PASSWORD',
      ],
      migrate: ['HOSTED_DATABASE_MIGRATION_PASSWORD'],
      verify: ['HOSTED_DATABASE_RUNTIME_PASSWORD'],
    };
    for (const [operation, secrets] of Object.entries(expected)) {
      const before = calls.length;
      const completed = await dispatch('database', operation);
      assert.equal(completed.code, 0);
      assert.deepStrictEqual(
        completed.logs,
        operation === 'inspect'
          ? [
              'Read-only inspection: roles `nologin`; migration metadata `absent`. This is not a grant/readiness verification or authorization to repair.',
            ]
          : [],
      );
      assert.equal(calls.length, before + 1);
      const child = calls.at(-1);
      assert.equal(child.args.at(-1), operation);
      assert.deepStrictEqual(
        Object.keys(child.env)
          .filter((name) => name.endsWith('_PASSWORD'))
          .sort(),
        secrets.sort(),
      );
      if (operation === 'verify') {
        const evidence = readFileSync(evidencePath, 'utf8');
        assert.deepStrictEqual(JSON.parse(evidence), {
          version: 1,
          kind: 'database',
          repository: 'wintermuted/game-of-life',
          workflow: workflowPath,
          sourceSha: source,
          runId: '101',
          runAttempt: 1,
          targetSha256: digest,
          target,
          schemaVersion: 4,
        });
        assert.deepStrictEqual(readdirSync(evidenceDirectory), ['evidence.json']);
        assert.equal(/protected-|password|must not escape/.test(evidence), false);
        assert.equal((await dispatch('database', 'verify')).code, 1);
        assert.equal(readFileSync(evidencePath, 'utf8'), evidence);
        rmSync(evidenceDirectory, { recursive: true });
      } else {
        assert.equal(existsSync(evidencePath), false);
      }
    }
    const before = calls.length;
    assert.equal(
      (await dispatch('database', 'bootstrap', { target_sha256: '0'.repeat(64) })).code,
      1,
    );
    assert.equal(
      (await dispatch('database', 'bootstrap', { approval_reference: 'wrong' })).code,
      1,
    );
    authority = 'c'.repeat(40);
    assert.equal((await dispatch('database', 'migrate')).code, 1);
    assert.equal(calls.length, before);
    authority = source;
    failedRead = true;
    const failedPreflight = await dispatch('inventory', 'preflight');
    assert.equal(failedPreflight.code, 1);
    assert.deepStrictEqual(failedPreflight.logs, []);
    failedRead = false;
    failedDatabase = true;
    const failedInspection = await dispatch('database', 'inspect');
    assert.equal(failedInspection.code, 1);
    assert.deepStrictEqual(failedInspection.logs, []);
    assert.equal((await dispatch('database', 'migrate')).code, 1);
    assert.equal((await dispatch('database', 'verify')).code, 1);
    assert.equal(existsSync(evidencePath), false);
    failedDatabase = false;
    for (const invalid of [
      '{"roles":"protected-inspection","migrations":"absent"}',
      '{"roles":"nologin","migrations":"absent","password":"protected-extra"}',
      'protected raw query output',
    ]) {
      inspectionOutput = invalid;
      const refused = await dispatch('database', 'inspect');
      assert.equal(refused.code, 1);
      assert.deepStrictEqual(refused.logs, []);
      assert.equal(existsSync(refused.summary), false);
    }
    target = { ...target, unreviewed_password: 'protected-extra' };
    digest = targetDigest(target);
    assert.equal((await dispatch('database', 'verify')).code, 1);
    assert.equal(existsSync(evidencePath), false);
    assert.equal(
      [...messages, ...logs].some((message) =>
        /protected-|raw protected|must not escape/.test(message),
      ),
      false,
    );
  } finally {
    process.argv = savedArgv;
    for (const key of Object.keys(process.env)) if (!(key in savedEnv)) delete process.env[key];
    Object.assign(process.env, savedEnv);
    process.exitCode = savedExitCode;
    t.mock.restoreAll();
    syncBuiltinESMExports();
    rmSync(root, { recursive: true, force: true });
  }
});
