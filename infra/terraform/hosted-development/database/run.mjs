import { appendFileSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { Refusal } from '../ci/guards.mjs';
import { dispatchContext, requireCondition, targetDigest } from './guards.mjs';
import { freshAuthority, inventory } from './inventory.mjs';

const env = process.env;

async function main() {
  const inputs = dispatchContext(env, JSON.parse(readFileSync(env.GITHUB_EVENT_PATH, 'utf8')));
  requireCondition(Boolean(env.GH_TOKEN), 'Missing scoped GitHub authority token.');
  await freshAuthority(env);
  if (process.argv[2] === 'inventory') {
    const target = await inventory(env, inputs);
    const digest = targetDigest(target);
    requireCondition(
      inputs.operation === 'preflight' || inputs.target_sha256 === digest,
      'Reviewed preflight digest differs from current source, state or target. Request a new read-only preflight.',
    );
    appendFileSync(
      env.GITHUB_OUTPUT,
      `target=${JSON.stringify(target)}\ntarget_sha256=${digest}\n`,
    );
    appendFileSync(
      env.GITHUB_STEP_SUMMARY,
      [
        '## Read-only consumer database inventory',
        '',
        `Source: \`${env.GITHUB_SHA}\`; run: \`${env.GITHUB_RUN_ID}\`; attempt: \`1\`.`,
        `Original infrastructure apply run: \`${target.infrastructureRun}\`.`,
        `Target SHA-256: \`${digest}\`.`,
        `Project: \`${target.projectId}\`; branch: \`${target.branchId}\`; database: \`${target.database}\`.`,
        `Direct host: \`${target.directHost}\`; pooled host: \`${target.pooledHost}\`.`,
        'Current ownership state exactly matches the successful apply snapshot; no duplicate named project or extra branches/databases.',
        'Neon API reports Free, Oregon/PG17, min/max 0.25 CU, six-hour history and a 300-second suspension setting.',
        'Actual idle suspension, schema/grants, cross-project isolation, enrollment and authenticated acceptance are not proven by this inventory.',
        'No database connection, SQL, password lookup/reset, provisioning or deployment was performed by this job.',
        '',
      ].join('\n'),
    );
    return;
  }
  requireCondition(
    process.argv[2] === 'database' &&
      inputs.operation !== 'preflight' &&
      env.HOSTED_DATABASE_APPROVAL_REFERENCE === inputs.approval_reference &&
      Boolean(env.HOSTED_DATABASE_APPROVAL_REFERENCE),
    'A separate stage dispatch must match the protected database approval reference.',
  );
  const target = JSON.parse(env.HOSTED_DATABASE_TARGET ?? 'null');
  requireCondition(
    target?.source === env.GITHUB_SHA &&
      target.infrastructureRun === inputs.infrastructure_run_id &&
      targetDigest(target) === inputs.target_sha256,
    'The fresh inventory job target does not match this reviewed source and dispatch.',
  );
  const required = {
    inspect: ['HOSTED_DATABASE_ADMIN_PASSWORD'],
    bootstrap: ['HOSTED_DATABASE_ADMIN_PASSWORD'],
    'initialize-login': [
      'HOSTED_DATABASE_ADMIN_PASSWORD',
      'HOSTED_DATABASE_MIGRATION_PASSWORD',
      'HOSTED_DATABASE_RUNTIME_PASSWORD',
    ],
    migrate: ['HOSTED_DATABASE_MIGRATION_PASSWORD'],
    verify: ['HOSTED_DATABASE_RUNTIME_PASSWORD'],
  }[inputs.operation];
  const childEnv = {
    PATH: env.PATH,
    HOME: env.HOME,
    LANG: 'C.UTF-8',
    HOSTED_DATABASE_TARGET: JSON.stringify(target),
  };
  for (const name of required) {
    requireCondition(Boolean(env[name]), `Missing stage-specific credential: ${name}.`);
    childEnv[name] = env[name];
  }
  await freshAuthority(env);
  const result = spawnSync(
    process.execPath,
    ['--import', 'tsx', 'packages/server/scripts/hosted-database/execute.ts', inputs.operation],
    { env: childEnv, encoding: 'utf8', timeout: 180000, maxBuffer: 1024 * 1024 },
  );
  requireCondition(
    !result.error && result.status === 0,
    'Database stage failed; protected output withheld. Stop for read-only reconciliation, not automatic retry or credential rotation.',
  );
  let disposition = '';
  if (inputs.operation === 'inspect') {
    const report = JSON.parse(result.stdout);
    requireCondition(
      ['absent', 'partial', 'nologin', 'enabled', 'mixed'].includes(report.roles) &&
        ['absent', 'present-unverified'].includes(report.migrations) &&
        Object.keys(report).sort().join(',') === 'migrations,roles',
      'Read-only database inspection returned an unrecognized disposition; output withheld.',
    );
    disposition = `Read-only inspection: roles \`${report.roles}\`; migration metadata \`${report.migrations}\`. This is not a grant/readiness verification or authorization to repair.`;
  }
  appendFileSync(
    env.GITHUB_STEP_SUMMARY,
    [
      `## Hosted database ${inputs.operation} completed`,
      '',
      `Source: \`${env.GITHUB_SHA}\`; run: \`${env.GITHUB_RUN_ID}\`; target SHA-256: \`${inputs.target_sha256}\`.`,
      `Project: \`${target.projectId}\`; branch: \`${target.branchId}\`; database: \`${target.database}\`.`,
      inputs.operation === 'inspect'
        ? disposition
        : inputs.operation === 'verify'
          ? 'Verified restricted LOGIN roles, exact migrations 1-4, table ownership and runtime grants over verified TLS.'
          : 'Only the explicitly selected database stage ran; review later verification before release.',
      'No provider credentials, cross-project authentication, runtime secret bundle, enrollment or application deployment were changed or verified.',
      'Explicit owner dispatch is the approval boundary; environment reviewers are recommended where supported, not assumed present.',
      '',
    ].join('\n'),
  );
}

try {
  await main();
} catch (error) {
  console.error(
    error instanceof Refusal
      ? error.message
      : 'Database CI failed; protected inventory/database details withheld. Stop and reconcile; no automatic retry.',
  );
  process.exitCode = 1;
}
