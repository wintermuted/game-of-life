import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import {
  dispatchContext,
  sha256,
  stateSnapshot,
  verifyAuthority,
  verifyManifest,
  verifyOrigin,
  verifyPlan,
  workflowPath,
} from './guards.mjs';

const source = 'a'.repeat(40);
const digest = 'b'.repeat(64);
const env = {
  GITHUB_ACTIONS: 'true',
  GITHUB_EVENT_NAME: 'workflow_dispatch',
  GITHUB_REPOSITORY: 'wintermuted/game-of-life',
  GITHUB_REF: 'refs/heads/master',
  GITHUB_WORKFLOW_REF: `wintermuted/game-of-life/${workflowPath}@refs/heads/master`,
  GITHUB_SHA: source,
  GITHUB_WORKFLOW_SHA: source,
  GITHUB_RUN_ATTEMPT: '1',
  GITHUB_RUN_ID: '123',
  GITHUB_TRIGGERING_ACTOR: 'operator',
  GITHUB_ACTOR: 'operator',
};
const inputs = {
  operation: 'plan',
  source_sha: source,
  confirmation: 'PLAN',
  free_quota_verified: 'true',
  state_recovery_verified: 'true',
  plan_run_id: '',
  plan_sha256: '',
};
const approval = {
  ...inputs,
  operation: 'apply',
  confirmation: 'APPLY',
  plan_run_id: '122',
  plan_sha256: digest,
};

function plan() {
  return {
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
        change: {
          actions: ['create'],
          before: null,
          after: {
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
          },
        },
      },
    ],
  };
}

test('only explicit current-master user dispatch permits plan or a separate exact-plan approval', () => {
  assert.deepStrictEqual(dispatchContext(env, { inputs }), inputs);
  assert.deepStrictEqual(dispatchContext(env, { inputs: approval }), approval);
  for (const change of [
    { GITHUB_EVENT_NAME: 'pull_request' },
    { GITHUB_REF: 'refs/heads/feature' },
    { GITHUB_REPOSITORY: 'attacker/fork' },
    { GITHUB_SHA: 'c'.repeat(40) },
    { GITHUB_RUN_ATTEMPT: '2' },
    { GITHUB_TRIGGERING_ACTOR: 'someone-else' },
    { GITHUB_WORKFLOW_REF: 'different-workflow' },
    { GITHUB_WORKFLOW_SHA: 'stale-workflow' },
  ])
    assert.throws(() => dispatchContext({ ...env, ...change }, { inputs }));
  for (const change of [
    { confirmation: '' },
    { free_quota_verified: 'false' },
    { state_recovery_verified: 'false' },
    { plan_run_id: '123' },
    { plan_sha256: 'not-a-digest' },
  ])
    assert.throws(() => dispatchContext(env, { inputs: { ...approval, ...change } }));
  assert.throws(() => dispatchContext(env, { inputs: { ...inputs, plan_sha256: digest } }));
  verifyAuthority(
    env,
    { type: 'User', login: 'operator' },
    { permission: 'write' },
    { object: { sha: source } },
  );
  assert.throws(() =>
    verifyAuthority(
      env,
      { type: 'Bot', login: 'operator' },
      { permission: 'admin' },
      { object: { sha: source } },
    ),
  );
  assert.throws(() =>
    verifyAuthority(
      env,
      { type: 'User', login: 'operator' },
      { permission: 'read' },
      { object: { sha: source } },
    ),
  );
  assert.throws(() =>
    verifyAuthority(
      env,
      { type: 'User', login: 'operator' },
      { permission: 'admin' },
      { object: { sha: 'stale' } },
    ),
  );
});

test('saved-plan origin must be successful, same workflow/source, first attempt and fresh', () => {
  const now = Date.parse('2026-12-10T01:00:00Z');
  const run = {
    id: 122,
    run_attempt: 1,
    status: 'completed',
    conclusion: 'success',
    event: 'workflow_dispatch',
    head_branch: 'master',
    head_sha: source,
    path: workflowPath,
    workflow_id: 45,
    repository: { full_name: 'wintermuted/game-of-life' },
    created_at: '2026-12-10T00:00:00Z',
  };
  verifyOrigin(run, { workflow_id: 45 }, approval, now);
  for (const change of [
    { id: 100 },
    { run_attempt: 2 },
    { conclusion: 'failure' },
    { status: 'in_progress' },
    { head_sha: 'stale' },
    { head_branch: 'feature' },
    { workflow_id: 99 },
    { path: 'other.yml' },
    { event: 'pull_request' },
    { repository: { full_name: 'attacker/fork' } },
    { created_at: '2026-12-09T18:00:00Z' },
    { created_at: '2026-12-11T00:00:00Z' },
  ])
    assert.throws(() => verifyOrigin({ ...run, ...change }, { workflow_id: 45 }, approval, now));
});

test('only absent or empty dedicated state permits creation; existing resources are never adopted', () => {
  assert.equal(stateSnapshot(null).digest, 'absent');
  const state = { version: 4, lineage: 'new-lineage', serial: 1, resources: [] };
  const bytes = Buffer.from(JSON.stringify(state));
  assert.deepStrictEqual(stateSnapshot(bytes), {
    digest: sha256(bytes),
    lineage: 'new-lineage',
    serial: 1,
  });
  for (const resource of ['neon_database', 'neon_project'])
    assert.throws(() =>
      stateSnapshot(Buffer.from(JSON.stringify({ ...state, resources: [{ type: resource }] }))),
    );
  assert.throws(() => stateSnapshot(Buffer.from('{}')));
});

test('plan guard permits only the new consumer project and exact reviewed Free defaults', () => {
  verifyPlan(plan(), 'org-test');
  for (const actions of [['delete'], ['update'], ['delete', 'create'], ['no-op']]) {
    const changed = plan();
    changed.resource_changes[0].change.actions = actions;
    assert.throws(() => verifyPlan(changed, 'org-test'));
  }
  for (const [field, value] of Object.entries({
    name: 'identity',
    org_id: 'org-other',
    region_id: 'aws-us-east-1',
    pg_version: 18,
    database_name: 'identity',
    database_user: 'life_runtime',
    branch: { name: 'other' },
    history_retention_seconds: 86400,
    autoscaling_limit_min_cu: 0.5,
    autoscaling_limit_max_cu: 1,
    suspend_timeout_seconds: -1,
  })) {
    const changed = plan();
    changed.resource_changes[0].change.after[field] = value;
    assert.throws(
      () => verifyPlan(changed, 'org-test'),
      (error) => {
        assert.ok(
          error.message.includes(
            `Mismatched fields: ${field === 'branch' ? 'branch.name' : field}.`,
          ),
        );
        assert.ok(error.message.endsWith('Values withheld.'));
        return true;
      },
    );
  }
  for (const mutate of [
    (p) => p.resource_changes.push(p.resource_changes[0]),
    (p) => {
      p.resource_changes[0].change.importing = { id: 'foreign-project' };
    },
    (p) => {
      p.resource_changes[0].previous_address = 'neon_project.identity';
    },
    (p) => {
      p.resource_drift = [{}];
    },
    (p) => {
      p.deferred_changes = [{}];
    },
    (p) => {
      p.action_invocations = [{}];
    },
    (p) => {
      p.complete = false;
    },
    (p) => {
      p.checks = [{ status: 'unknown' }];
    },
    (p) => {
      p.configuration.root_module.module_calls = { hidden: {} };
    },
    (p) => {
      p.configuration.root_module.resources[0].expressions.primary_compute = {};
    },
    (p) => {
      p.configuration.root_module.resources[0].provisioners = [{}];
    },
  ]) {
    const changed = plan();
    mutate(changed);
    assert.throws(() => verifyPlan(changed, 'org-test'));
  }
});

test('plan mismatch diagnostics name only fixed fields, never unknown or supplied values', () => {
  const changed = plan();
  changed.resource_changes[0].change.after.org_id = 'private-organization-value';
  delete changed.resource_changes[0].change.after.pg_version;
  changed.variables.free_quota_verified.value = false;
  assert.throws(
    () => verifyPlan(changed, 'org-test'),
    (error) => {
      assert.match(error.message, /variables.free_quota_verified, org_id, pg_version/);
      assert.doesNotMatch(error.message, /private-organization-value|org-test/);
      return true;
    },
  );
});

test('approval guards still reject CLI string booleans instead of coercing truthy inputs', () => {
  for (const field of ['provisioning_approved', 'free_quota_verified']) {
    const changed = plan();
    changed.variables[field].value = 'true';
    assert.throws(
      () => verifyPlan(changed, 'org-test'),
      (error) => error.message.includes(`Mismatched fields: variables.${field}.`),
    );
  }
});

test('real entry point refuses local execution without invoking Terraform, AWS or printing secrets', () => {
  const result = spawnSync(
    process.execPath,
    [fileURLToPath(new URL('./run.mjs', import.meta.url))],
    {
      env: { ...process.env, GITHUB_ACTIONS: 'false', GH_TOKEN: 'protected-fixture-never-log' },
      encoding: 'utf8',
    },
  );
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Only an explicit manual GitHub dispatch/);
  assert.doesNotMatch(`${result.stdout}${result.stderr}`, /protected-fixture-never-log/);
});

test('artifact transfer binds exact bytes, source/lockfile, originating run, organization and original state', () => {
  const bytes = Buffer.from('protected-saved-plan-fixture');
  const expected = {
    runId: '122',
    source,
    sourceDigest: digest,
    organization: 'org-test',
    planDigest: sha256(bytes),
    state: stateSnapshot(null),
  };
  const manifest = { version: 1, attempt: 1, ...expected };
  verifyManifest(manifest, expected, bytes);
  for (const change of [
    { runId: '999' },
    { attempt: 2 },
    { source: 'stale' },
    { sourceDigest: 'changed-lockfile' },
    { organization: 'org-other' },
    { planDigest: digest },
    { state: { digest: 'changed-state', lineage: 'other', serial: 10 } },
  ])
    assert.throws(() => verifyManifest({ ...manifest, ...change }, expected, bytes));
  assert.throws(() => verifyManifest(manifest, expected, Buffer.from('tampered-plan')));
});

test('tracked workflow permits only failure-scoped ciphertext artifacts and no automatic infrastructure trigger', () => {
  const workflow = readFileSync(
    new URL('../../../../.github/workflows/hosted-infrastructure.yml', import.meta.url),
    'utf8',
  );
  assert.match(workflow, /workflow_dispatch:/);
  assert.doesNotMatch(
    workflow,
    /\n  (push|pull_request|workflow_run|schedule):|download-artifact|-auto-approve|-lock=false/,
  );
  assert.match(workflow, /path: \$\{\{ steps.operation.outputs.recovery_file \}\}/);
  assert.match(workflow, /failure\(\) && steps.operation.outputs.recovery_file != ''/);
  assert.match(workflow, /retention-days: 7/);
  assert.match(workflow, /steps.recovery-upload.outcome == 'success'/);
  assert.match(workflow, /cancel-in-progress: false/);
  assert.match(workflow, /environment: hosted-infrastructure/);
  assert.match(workflow, /ref: \$\{\{ github.sha \}\}/);
  const runner = readFileSync(new URL('./run.mjs', import.meta.url), 'utf8');
  assert.match(runner, /'-lockfile=readonly'/);
  assert.match(runner, /'-lock-timeout=60s'/);
  assert.match(runner, /'apply', '-input=false', '-lock-timeout=60s', planPath/);
  assert.doesNotMatch(runner, /terraform.*destroy|auto-approve/);
});
