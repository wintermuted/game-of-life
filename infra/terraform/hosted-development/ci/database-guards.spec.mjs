import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  dispatchContext,
  targetFromState,
  targetDigest,
  verifyInfrastructureRun,
  verifyInventory,
  workflowPath,
} from '../database/guards.mjs';
import { listInventory } from '../database/inventory.mjs';
import { infrastructureRun, inventoryFixture, source, stateFixture } from './database-fixture.mjs';

function target(state = stateFixture()) {
  const bytes = Buffer.from(JSON.stringify(state));
  return targetFromState(bytes, bytes, 'org-test', infrastructureRun, source);
}

test('database stages require first-attempt manual master provenance and operation-specific approval', () => {
  const env = {
    GITHUB_ACTIONS: 'true',
    GITHUB_EVENT_NAME: 'workflow_dispatch',
    GITHUB_REPOSITORY: 'wintermuted/game-of-life',
    GITHUB_REF: 'refs/heads/master',
    GITHUB_WORKFLOW_REF: `wintermuted/game-of-life/${workflowPath}@refs/heads/master`,
    GITHUB_WORKFLOW_SHA: source,
    GITHUB_SHA: source,
    GITHUB_RUN_ATTEMPT: '1',
    GITHUB_TRIGGERING_ACTOR: 'operator',
    GITHUB_ACTOR: 'operator',
    GITHUB_RUN_ID: '101',
  };
  const inputs = {
    operation: 'preflight',
    source_sha: source,
    infrastructure_run_id: '100',
    confirmation: 'PREFLIGHT',
  };
  assert.equal(dispatchContext(env, { inputs }).operation, 'preflight');
  for (const [key, value] of Object.entries({
    GITHUB_EVENT_NAME: 'pull_request',
    GITHUB_REF: 'refs/heads/feature',
    GITHUB_RUN_ATTEMPT: '2',
    GITHUB_WORKFLOW_SHA: 'b'.repeat(40),
    GITHUB_TRIGGERING_ACTOR: 'someone-else',
    GITHUB_REPOSITORY: 'fork/game-of-life',
  }))
    assert.throws(() => dispatchContext({ ...env, [key]: value }, { inputs }), /fresh/);
  for (const operation of ['bootstrap', 'initialize-login', 'migrate', 'verify']) {
    const stage = { ...inputs, operation, confirmation: operation.toUpperCase() };
    assert.throws(() => dispatchContext(env, { inputs: stage }), /digest/);
    assert.equal(
      dispatchContext(env, {
        inputs: {
          ...stage,
          target_sha256: 'c'.repeat(64),
          approval_reference: 'approved-db-scope',
        },
      }).operation,
      operation,
    );
    assert.throws(
      () =>
        dispatchContext(env, {
          inputs: {
            ...stage,
            target_sha256: 'c'.repeat(64),
            approval_reference: 'approved-db-scope',
            confirmation: 'MUTATE',
          },
        }),
      /fresh/,
    );
  }
});

test('inventory binds successful apply provenance and exact dedicated ownership without leaking state', () => {
  verifyInfrastructureRun(infrastructureRun, '100');
  for (const change of [
    { run_attempt: 2 },
    { event: 'pull_request' },
    { conclusion: 'failure' },
    { path: workflowPath },
    { repository: { full_name: 'fork/game-of-life' } },
  ]) {
    assert.throws(() => verifyInfrastructureRun({ ...infrastructureRun, ...change }, '100'));
  }
  const safe = target();
  assert.equal(JSON.stringify(safe).includes('password'), false);
  const bytes = Buffer.from(JSON.stringify(stateFixture()));
  assert.throws(
    () => targetFromState(bytes, Buffer.from('{}'), 'org-test', infrastructureRun, source),
    /differs/,
  );
  for (const mutate of [
    (state) => {
      state.resources.push(state.resources[0]);
    },
    (state) => {
      state.resources[0].instances[0].attributes.org_id = 'org-other';
    },
    (state) => {
      state.resources[0].instances[0].attributes.database_name = 'identity';
    },
    (state) => {
      state.outputs.consumer_database.value.direct_host = 'attacker.example';
    },
    (state) => {
      state.resources[0].instances[0].attributes.autoscaling_limit_max_cu = 1;
    },
  ]) {
    const state = stateFixture();
    mutate(state);
    assert.throws(() => target(state), /ownership/);
  }
  assert.notEqual(targetDigest(safe), targetDigest({ ...safe, source: 'd'.repeat(40) }));
});

test('live inventory accepts documented Free suspension representations without an unsupported passwordless gate', () => {
  for (const plan of ['free', 'free_v2']) {
    for (const timeout of [0, 300]) {
      for (const passwordless of [true, false]) {
        const data = inventoryFixture();
        data.organization.plan = plan;
        data.endpoints[0].suspend_timeout_seconds = timeout;
        data.endpoints[0].passwordless_access = passwordless;
        verifyInventory(target(), data);
      }
    }
  }
  for (const timeout of [-1, 60, 600, '0', '300', null, undefined]) {
    const data = inventoryFixture();
    data.endpoints[0].suspend_timeout_seconds = timeout;
    assert.throws(() => verifyInventory(target(), data), /endpoint.suspend_timeout_seconds/);
  }
});

test('live inventory still refuses duplicate projects, extra targets and paid or unknown plans', () => {
  for (const plan of ['launch', 'scale', 'business', 'enterprise', 'free_v3', '', null]) {
    const data = inventoryFixture();
    data.organization.plan = plan;
    assert.throws(() => verifyInventory(target(), data), /organization.plan/);
  }
  for (const mutate of [
    (data) => {
      data.projects.push({ ...data.projects[0], id: 'duplicate' });
    },
    (data) => {
      data.branches.push({ ...data.branches[0], id: 'br-foreign' });
    },
    (data) => {
      data.endpoints[0].host = 'foreign.neon.tech';
    },
    (data) => {
      data.databases.push({ name: 'identity' });
    },
    (data) => {
      data.databases[0].owner_name = 'identity_bootstrap';
    },
  ]) {
    const data = inventoryFixture();
    mutate(data);
    assert.throws(() => verifyInventory(target(), data), /Live Neon inventory/);
  }
});

test('project inventory follows opaque cursors, refuses unavailable entries and bounds repeated pages', async () => {
  const urls = [];
  const result = await listInventory(
    async (url) => {
      urls.push(url);
      return urls.length === 1
        ? { projects: [{ id: 'first' }], pagination: { cursor: 'opaque:cursor' } }
        : { projects: [] };
    },
    'projects?org_id=org-test&limit=400',
    'projects',
    'cursor',
  );
  assert.deepStrictEqual(result, [{ id: 'first' }]);
  assert.equal(new URL(urls[1]).searchParams.get('cursor'), 'opaque:cursor');
  await assert.rejects(
    listInventory(
      async () => ({
        projects: [],
        unavailable_project_ids: ['unknown'],
      }),
      'projects',
      'projects',
    ),
    /incomplete/,
  );
  await assert.rejects(
    listInventory(
      async () => ({
        branches: [{}],
        pagination: { next: 'same' },
      }),
      'projects/test/branches',
      'branches',
    ),
    /advance/,
  );
});

test('live inventory mismatch diagnostics identify fixed fields without echoing provider values', () => {
  const data = inventoryFixture();
  data.endpoints[0].suspend_timeout_seconds = 'unexpected-sensitive-value';
  assert.throws(
    () => verifyInventory(target(), data),
    (error) => {
      assert.match(error.message, /endpoint.suspend_timeout_seconds/);
      assert.equal(error.message.includes('unexpected-sensitive-value'), false);
      return true;
    },
  );
});
