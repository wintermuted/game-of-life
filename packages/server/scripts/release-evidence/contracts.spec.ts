import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  databaseTarget,
  freshnessMilliseconds,
  verifyDatabaseReport,
  verifyProviderReport,
  verifyRun,
} from './contracts.js';
import { releaseContext } from './verify.js';
import {
  database,
  databaseReport,
  env,
  event,
  inputs,
  now,
  provider,
  providerReport,
  request,
  run,
  source,
  target,
  targetSha256,
  workflow,
} from './fixtures.js';

test('database evidence binds exact canonical ordered target, source, schema and runtime inputs', (): void => {
  const report = databaseReport();
  report.target = Object.fromEntries(Object.entries(target).reverse());
  assert.deepStrictEqual(verifyDatabaseReport(report, database, targetSha256, inputs), target);
  assert.deepStrictEqual(databaseTarget(report.target), target);
  for (const override of [
    { sourceSha: 'e'.repeat(40) },
    { repository: 'other/game-of-life' },
    { workflow: '.github/workflows/impostor.yml' },
    { runId: '99' },
    { runAttempt: 2 },
    { schemaVersion: 3 },
    { kind: 'preflight' },
    { targetSha256: 'f'.repeat(64) },
    { target: { ...target, projectId: 'other-project' } },
    { target: { ...target, stateDigest: 'e'.repeat(64) } },
    { target: { ...target, infrastructureSource: 'e'.repeat(40) } },
    { target: { ...target, adminPassword: 'forbidden' } },
    { credentials: 'forbidden' },
  ])
    assert.throws(() =>
      verifyDatabaseReport({ ...databaseReport(), ...override }, database, targetSha256, inputs),
    );
  for (const life of [
    { ...inputs.life, PGHOST: 'ep-other-pooler.us-west-2.aws.neon.tech' },
    { ...inputs.life, PGUSER: 'life_bootstrap' },
    { ...inputs.life, PGPASSWORD: 'forbidden' },
  ])
    assert.throws(() => verifyDatabaseReport(report, database, targetSha256, { ...inputs, life }));
});

test('provider evidence requires actual probe claims, exact enrollment and separate owner attestations', (): void => {
  assert.equal(
    verifyProviderReport(providerReport(), provider, source, targetSha256, inputs),
    '24',
  );
  for (const override of [
    { consumerSourceSha: 'f'.repeat(40) },
    { consumerTargetSha256: 'f'.repeat(64) },
    { clientId: 'other-client' },
    { operation: 'register-client' },
    { issuer: 'https://other.example/api/auth' },
    { origin: 'https://other.example' },
    { deletionCron: '0 0 * * *' },
    { providerDeploymentRunId: '' },
    { paths: { callback: '/callback' } },
    { isolation: { ownProjectQueries: false, foreignAuthenticationRejected: true } },
    { isolation: { ownProjectQueries: true, foreignAuthenticationRejected: 'true' } },
    {
      isolation: {
        ownProjectQueries: true,
        foreignAuthenticationRejected: true,
        networkError: true,
      },
    },
    { attestations: { consumerDatabaseIsolationVerified: true } },
    {
      attestations: {
        'credentialHandoffVerified,credentialIsolationVerified,lifecycleMigrationAndGrantsVerified': true,
      },
    },
    {
      attestations: {
        credentialIsolationVerified: true,
        lifecycleMigrationAndGrantsVerified: true,
        credentialHandoffVerified: false,
      },
    },
    { hostedAcceptanceComplete: true },
  ])
    assert.throws(() =>
      verifyProviderReport(
        { ...providerReport(), ...override },
        provider,
        source,
        targetSha256,
        inputs,
      ),
    );
});

test('successful evidence must use actual canonical workflow identity and fresh first-attempt human dispatch', (): void => {
  assert.equal(
    verifyRun(run(database), workflow(database.workflow), database, 'master', now).id,
    21,
  );
  for (const override of [
    { workflow_id: 999 },
    { path: '.github/workflows/impostor.yml' },
    { repository: { full_name: 'fork/game-of-life' } },
    { head_repository: { full_name: 'fork/game-of-life' } },
    { head_sha: 'f'.repeat(40) },
    { head_branch: 'feature' },
    { event: 'pull_request' },
    { run_attempt: 2 },
    { status: 'in_progress' },
    { conclusion: 'failure' },
    { actor: { id: 9, login: 'bot', type: 'Bot' } },
    { triggering_actor: { id: 11, login: 'other' } },
    { created_at: new Date(now - freshnessMilliseconds - 1).toISOString() },
    { updated_at: new Date(now + 1).toISOString() },
    { created_at: 'invalid' },
  ])
    assert.throws(() =>
      verifyRun(
        { ...run(database), ...override },
        workflow(database.workflow),
        database,
        'master',
        now,
      ),
    );
  for (const override of [
    { path: '.github/workflows/copy.yml' },
    { id: 999 },
    { state: 'disabled_manually' },
  ])
    assert.throws(() =>
      verifyRun(
        run(database),
        { ...workflow(database.workflow), ...override },
        database,
        'master',
        now,
      ),
    );
});

test('release authorization explicitly binds source, target, confirmation, protected approval and canonical context', (): void => {
  assert.deepStrictEqual(releaseContext(env, event), request);
  for (const override of [
    { GITHUB_REPOSITORY: 'fork/game-of-life' },
    { GITHUB_WORKFLOW_SHA: 'f'.repeat(40) },
    {
      GITHUB_WORKFLOW_REF: `${env.GITHUB_REPOSITORY}/.github/workflows/copy.yml@refs/heads/master`,
    },
    { GITHUB_RUN_ATTEMPT: '2' },
    { GITHUB_TRIGGERING_ACTOR: 'other' },
    { GITHUB_REF: 'refs/heads/feature' },
    { HOSTED_APPROVAL_REFERENCE: '' },
  ])
    assert.throws(() => releaseContext({ ...env, ...override }, event));
  for (const override of [
    { source_sha: 'f'.repeat(40) },
    { target_sha256: '' },
    { database_run_id: '' },
    { provider_source_sha: 'main' },
    { confirmation: '' },
    { approval_reference: 'different' },
    { operator_attestations_verified: 'false' },
    { deploy_hosted: 'false' },
  ])
    assert.throws(() => releaseContext(env, { inputs: { ...event.inputs, ...override } }));
});
