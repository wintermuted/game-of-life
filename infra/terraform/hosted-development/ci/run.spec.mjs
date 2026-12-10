import assert from 'node:assert/strict';
import childProcess from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { generateKeyPairSync } from 'node:crypto';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { bucket, prefix, sha256, workflowPath } from './guards.mjs';
import { cleanupRecovery, decryptRecovery } from './recovery.mjs';

test('real entry point transfers only private exact saved plans, refuses tampering and never auto-applies', async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'life-iac-fixture-'));
  const source = 'a'.repeat(40);
  const planBytes = Buffer.from('protected opaque plan fixture');
  const initialState = Buffer.from(
    JSON.stringify({ version: 4, lineage: 'new', serial: 0, resources: [] }),
  );
  const objects = new Map();
  const calls = [];
  let failApply = false;
  let stateWriteFailure = false;
  let failRecoveryUpload = false;
  let readError;
  let applyDirectory;
  const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const latestState = Buffer.from(
    JSON.stringify({
      version: 4,
      lineage: 'new',
      serial: 1,
      resources: [{ type: 'neon_project' }],
    }),
  );
  const savedEnv = { ...process.env };
  const savedExitCode = process.exitCode;
  const messages = [];
  const summary = join(root, 'summary.md');
  const eventPath = join(root, 'dispatch.json');
  const values = {
    name: 'game-of-life-hosted-dev',
    org_id: 'org-test',
    region_id: 'aws-us-west-2',
    pg_version: 17,
    database_name: 'game_of_life',
    database_user: 'life_bootstrap',
    branch: { name: 'hosted-development' },
    history_retention_seconds: 21600,
    autoscaling_limit_min_cu: 0.25,
    autoscaling_limit_max_cu: 0.25,
    suspend_timeout_seconds: 0,
  };
  const plan = {
    terraform_version: '1.14.0',
    applyable: true,
    complete: true,
    checks: [{ status: 'pass' }],
    variables: {
      neon_org_id: { value: 'org-test' },
      provisioning_approved: { value: true },
      free_quota_verified: { value: true },
    },
    configuration: {
      root_module: {
        resources: [
          {
            address: 'neon_project.consumer',
            provider_config_key: 'neon',
            expressions: {},
          },
        ],
      },
    },
    resource_changes: [
      {
        address: 'neon_project.consumer',
        mode: 'managed',
        provider_name: 'registry.terraform.io/neondatabase/neon',
        change: { actions: ['create'], before: null, after: values },
      },
    ],
  };
  const stateKey = `${prefix}/terraform.tfstate`;
  const originPrefix = `${prefix}/ci/run-100-attempt-1`;
  t.mock.method(console, 'error', (message) => messages.push(message));
  t.mock.method(globalThis, 'fetch', async (url) => {
    let response;
    if (url.includes('/users/operator')) response = { type: 'User', login: 'operator' };
    else if (url.endsWith('/collaborators/operator/permission')) response = { permission: 'write' };
    else if (url.endsWith('/git/ref/heads/master')) response = { object: { sha: source } };
    else if (url.endsWith('/environments/hosted-infrastructure'))
      response = { protection_rules: [] };
    else if (url.endsWith('/actions/runs/100'))
      response = {
        id: 100,
        run_attempt: 1,
        status: 'completed',
        conclusion: 'success',
        event: 'workflow_dispatch',
        head_branch: 'master',
        head_sha: source,
        path: workflowPath,
        workflow_id: 45,
        repository: { full_name: 'wintermuted/game-of-life' },
        created_at: new Date().toISOString(),
      };
    else if (url.endsWith(`/actions/runs/${process.env.GITHUB_RUN_ID}`))
      response = { workflow_id: 45 };
    else assert.fail(`Unexpected API request: ${url}`);
    return { ok: true, json: async () => response };
  });
  t.mock.method(childProcess, 'spawnSync', (program, args, options) => {
    calls.push({ program, args });
    const success = (stdout = '') => ({ status: 0, stdout, stderr: '' });
    if (program === 'aws') {
      assert.equal(args[args.indexOf('--bucket') + 1], bucket);
      const key = args[args.indexOf('--key') + 1];
      if (args.includes('get-object')) {
        if (readError) return { status: 1, stdout: '', stderr: readError };
        if (!objects.has(key))
          return { status: 1, stdout: '', stderr: 'An error occurred (NoSuchKey)' };
        writeFileSync(args[args.indexOf('--key') + 2], objects.get(key));
        return success();
      }
      assert.ok(args.includes('put-object'));
      assert.ok(
        key.startsWith(`${prefix}/ci/`),
        'Never overwrite shared or canonical state using AWS put.',
      );
      assert.equal(args[args.indexOf('--if-none-match') + 1], '*');
      if (key.endsWith('/errored.tfstate') && failRecoveryUpload)
        return { status: 1, stdout: '', stderr: 'protected R2 outage must not escape' };
      assert.ok(!objects.has(key));
      objects.set(key, readFileSync(args[args.indexOf('--body') + 1]));
      return success();
    }
    assert.equal(program, 'terraform');
    if (args[0] === 'version') return success('{"terraform_version":"1.14.0"}');
    if (args[0] === 'init') {
      assert.match(
        readFileSync(join(options.cwd, 'r2.backend.example.hcl'), 'utf8'),
        new RegExp(`bucket = "${bucket}"`),
      );
      // Exercise S3's first-plan empty state initialization before recording plan provenance.
      if (!objects.has(stateKey)) objects.set(stateKey, initialState);
      return success();
    }
    if (args[0] === 'workspace') return success('default\n');
    if (args[0] === 'plan') {
      const variablesArg = args.find((arg) => arg.startsWith('-var-file='));
      assert.ok(variablesArg, 'Use typed JSON inputs rather than primitive CLI strings.');
      assert.equal(
        args.some((arg) => arg.startsWith('-var=')),
        false,
      );
      assert.deepStrictEqual(
        JSON.parse(readFileSync(variablesArg.slice('-var-file='.length), 'utf8')),
        {
          provisioning_approved: true,
          free_quota_verified: true,
          neon_org_id: 'org-test',
        },
      );
      writeFileSync(join(options.cwd, 'consumer.tfplan'), planBytes);
      return success('protected terraform output must not escape');
    }
    if (args[0] === 'show') return success(JSON.stringify(plan));
    assert.equal(args[0], 'apply');
    assert.deepStrictEqual(readFileSync(args.at(-1)), planBytes);
    applyDirectory = options.cwd;
    if (stateWriteFailure) {
      writeFileSync(join(options.cwd, 'errored.tfstate'), latestState);
      return { status: 1, stdout: '', stderr: 'protected state write failure' };
    }
    objects.set(
      stateKey,
      Buffer.from(
        JSON.stringify({
          version: 4,
          lineage: 'new',
          serial: 1,
          resources: [{ type: 'neon_project' }],
        }),
      ),
    );
    if (failApply)
      return { status: 1, stdout: '', stderr: 'protected provider failure must not escape' };
    return success('protected provider output must not escape');
  });
  syncBuiltinESMExports();

  async function dispatch(
    runId,
    operation,
    extra = {},
    publicPem = publicKey.export({ type: 'spki', format: 'pem' }),
  ) {
    Object.assign(process.env, {
      GITHUB_ACTIONS: 'true',
      GITHUB_EVENT_NAME: 'workflow_dispatch',
      GITHUB_REPOSITORY: 'wintermuted/game-of-life',
      GITHUB_REF: 'refs/heads/master',
      GITHUB_WORKFLOW_REF: `wintermuted/game-of-life/${workflowPath}@refs/heads/master`,
      GITHUB_SHA: source,
      GITHUB_WORKFLOW_SHA: source,
      GITHUB_RUN_ATTEMPT: '1',
      GITHUB_RUN_ID: runId,
      GITHUB_ACTOR: 'operator',
      GITHUB_TRIGGERING_ACTOR: 'operator',
      GITHUB_EVENT_PATH: eventPath,
      GITHUB_STEP_SUMMARY: summary,
      GH_TOKEN: 'never-log-token',
      NEON_API_KEY: 'never-log-neon',
      AWS_ACCESS_KEY_ID: 'never-log-id',
      AWS_SECRET_ACCESS_KEY: 'never-log-secret',
      NEON_ORG_ID: 'org-test',
      TERRAFORM_RECOVERY_PUBLIC_KEY: publicPem,
      RUNNER_TEMP: root,
      GITHUB_OUTPUT: join(root, `outputs-${runId}`),
    });
    writeFileSync(
      eventPath,
      JSON.stringify({
        inputs: {
          operation,
          source_sha: source,
          confirmation: operation.toUpperCase(),
          free_quota_verified: 'true',
          state_recovery_verified: 'true',
          ...extra,
        },
      }),
    );
    process.exitCode = 0;
    await import(`./run.mjs?fixture=${runId}`);
    return process.exitCode;
  }

  try {
    assert.equal(await dispatch('100', 'plan'), 0);
    assert.equal(calls.filter((call) => call.args[0] === 'apply').length, 0);
    assert.deepStrictEqual(objects.get(`${originPrefix}/consumer.tfplan`), planBytes);
    const manifest = JSON.parse(objects.get(`${originPrefix}/manifest.json`));
    assert.equal(manifest.state.digest, sha256(initialState));
    assert.match(readFileSync(summary, 'utf8'), /No environment required reviewers/);
    const beforeInvalidKey = calls.length;
    assert.equal(
      await dispatch(
        '199',
        'apply',
        {
          plan_run_id: '100',
          plan_sha256: sha256(planBytes),
        },
        '',
      ),
      1,
    );
    assert.equal(
      calls.length,
      beforeInvalidKey,
      'Missing recovery key must refuse before any external operation.',
    );

    objects.set(`${originPrefix}/consumer.tfplan`, Buffer.from('tampered'));
    assert.equal(
      await dispatch('200', 'apply', { plan_run_id: '100', plan_sha256: sha256(planBytes) }),
      1,
    );
    assert.equal(calls.filter((call) => call.args[0] === 'apply').length, 0);
    assert.match(messages.at(-1), /Saved plan/);

    objects.set(`${originPrefix}/consumer.tfplan`, planBytes);
    assert.equal(
      await dispatch('201', 'apply', { plan_run_id: '100', plan_sha256: sha256(planBytes) }),
      0,
    );
    assert.equal(calls.filter((call) => call.args[0] === 'apply').length, 1);
    assert.ok(objects.has(`${prefix}/ci/run-201-attempt-1/state-after.tfstate`));

    objects.set(stateKey, initialState);
    failApply = true;
    assert.equal(
      await dispatch('202', 'apply', { plan_run_id: '100', plan_sha256: sha256(planBytes) }),
      1,
    );
    assert.ok(objects.has(`${prefix}/ci/run-202-attempt-1/state-after.tfstate`));
    assert.match(messages.at(-1), /Exact approved saved-plan apply failed/);
    assert.equal(calls.filter((call) => call.args[0] === 'apply').length, 2);
    assert.equal(
      await dispatch('203', 'apply', { plan_run_id: '100', plan_sha256: sha256(planBytes) }),
      1,
    );
    assert.equal(
      calls.filter((call) => call.args[0] === 'apply').length,
      2,
      'Never retry when partial resources exist.',
    );
    objects.set(stateKey, initialState);
    stateWriteFailure = true;
    const callsBefore = calls.length;
    assert.equal(
      await dispatch('204', 'apply', { plan_run_id: '100', plan_sha256: sha256(planBytes) }),
      1,
    );
    assert.deepStrictEqual(
      objects.get(`${prefix}/ci/run-204-attempt-1/errored.tfstate`),
      latestState,
    );
    assert.deepStrictEqual(
      objects.get(`${prefix}/ci/run-204-attempt-1/state-after.tfstate`),
      initialState,
    );
    const recoveryCalls = calls.slice(callsBefore);
    const uploadIndex = recoveryCalls.findIndex((call) =>
      call.args.includes(`${prefix}/ci/run-204-attempt-1/errored.tfstate`),
    );
    const remoteReadIndex = recoveryCalls.findIndex(
      (call, index) => index > uploadIndex && call.args.includes('get-object'),
    );
    assert.ok(uploadIndex >= 0 && remoteReadIndex > uploadIndex);
    assert.equal(
      existsSync(applyDirectory),
      false,
      'Clean only after latest local state is safely in R2.',
    );

    failRecoveryUpload = true;
    assert.equal(
      await dispatch('205', 'apply', { plan_run_id: '100', plan_sha256: sha256(planBytes) }),
      1,
    );
    const fallbackFile = join(root, 'life-recovery-205-attempt-1.encrypted.json');
    assert.deepStrictEqual(
      decryptRecovery(JSON.parse(readFileSync(fallbackFile)), privateKey),
      latestState,
    );
    assert.equal(
      existsSync(join(applyDirectory, 'errored.tfstate')),
      true,
      'Keep plaintext private until ciphertext upload is acknowledged.',
    );
    assert.match(readFileSync(join(root, 'outputs-205'), 'utf8'), /recovery_file=/);
    assert.match(messages.at(-1), /Ciphertext fallback staged/);
    cleanupRecovery(applyDirectory, fallbackFile, { runnerTemp: root, runId: '205' });
    assert.equal(existsSync(applyDirectory), false);
    for (const [index, code] of ['400', 'AccessDenied', 'UnrecognizedPrivateValue'].entries()) {
      readError = `An error occurred (${code}) when calling the GetObject operation: private-diagnostic`;
      const beforeReadFailure = calls.length;
      assert.equal(await dispatch(String(300 + index), 'plan'), 1);
      assert.match(messages.at(-1), /Protected R2 read failed/);
      assert.doesNotMatch(messages.at(-1), /private-diagnostic|UnrecognizedPrivateValue/);
      if (code !== 'UnrecognizedPrivateValue')
        assert.ok(messages.at(-1).includes(`R2 error ${code}.`));
      assert.equal(
        calls
          .slice(beforeReadFailure)
          .some((call) => call.program === 'terraform' && call.args[0] !== 'version'),
        false,
        'R2 errors must never be treated as absent state or reach Terraform init/plan/apply.',
      );
    }
    const output = `${readFileSync(summary, 'utf8')}\n${messages.join('\n')}`;
    assert.doesNotMatch(
      output,
      /never-log|protected terraform output|protected provider output|protected provider failure|protected R2 outage|opaque plan fixture/,
    );
  } finally {
    process.env = savedEnv;
    process.exitCode = savedExitCode;
    t.mock.restoreAll();
    syncBuiltinESMExports();
    rmSync(root, { recursive: true, force: true });
  }
});
