import { spawnSync } from 'node:child_process';
import {
  appendFileSync,
  chmodSync,
  copyFileSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  bucket,
  dispatchContext,
  endpoint,
  prefix,
  projectName,
  Refusal,
  sha256,
  stateSnapshot,
  verifyAuthority,
  verifyManifest,
  verifyOrigin,
  verifyPlan,
} from './guards.mjs';
import { preserveErroredState, recoveryKey } from './recovery.mjs';
import { r2Diagnostic } from './diagnostics.mjs';

const modulePath = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const env = process.env;
let directory;
const recovery = { retainRecovery: false };

function command(program, args, label, cwd = directory) {
  const result = spawnSync(program, args, {
    cwd,
    env: { ...env, TF_IN_AUTOMATION: '1', TF_INPUT: '0' },
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024,
  });
  if (result.error || result.status !== 0)
    throw new Refusal(
      `${label} failed; output was withheld because it may contain protected data. No automatic retry.${program === 'aws' ? ` ${r2Diagnostic(result)}` : ''}`,
    );
  return result.stdout;
}

async function github(path) {
  const response = await fetch(`https://api.github.com/repos/wintermuted/game-of-life/${path}`, {
    headers: {
      Authorization: `Bearer ${env.GH_TOKEN}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
    },
  });
  if (!response.ok)
    throw new Refusal('GitHub provenance/permission metadata could not be verified.');
  return response.json();
}

function aws(args, label) {
  return command(
    'aws',
    [
      '--endpoint-url',
      endpoint,
      '--region',
      'auto',
      '--no-cli-pager',
      's3api',
      ...args,
      '--bucket',
      bucket,
    ],
    label,
  );
}

function privateFile(name, bytes) {
  const path = join(directory, name);
  writeFileSync(path, bytes, { mode: 0o600, flag: 'wx' });
  return path;
}

function getObject(key, name, optional = false) {
  const destination = join(directory, name);
  const result = spawnSync(
    'aws',
    [
      '--endpoint-url',
      endpoint,
      '--region',
      'auto',
      '--no-cli-pager',
      's3api',
      'get-object',
      '--bucket',
      bucket,
      '--key',
      key,
      destination,
    ],
    { env, encoding: 'utf8', maxBuffer: 1024 * 1024 },
  );
  if (result.status !== 0 || result.error) {
    if (optional && result.status !== 0 && /\(NoSuchKey\)/.test(result.stderr ?? '')) return null;
    throw new Refusal(
      `Protected R2 read failed; only explicit NoSuchKey may represent empty state. ${r2Diagnostic(result)}`,
    );
  }
  return readFileSync(destination);
}

function putObject(key, file) {
  // Immutable run keys prevent overwrite, including retries and ambiguous prior writes.
  aws(['put-object', '--key', key, '--body', file, '--if-none-match', '*'], 'Protected R2 write');
}

async function freshAuthority() {
  const [actor, permission, master] = await Promise.all([
    fetch(`https://api.github.com/users/${encodeURIComponent(env.GITHUB_ACTOR)}`, {
      headers: { Authorization: `Bearer ${env.GH_TOKEN}` },
    }).then((response) => {
      if (!response.ok) throw new Refusal('User identity lookup failed.');
      return response.json();
    }),
    github(`collaborators/${encodeURIComponent(env.GITHUB_ACTOR)}/permission`),
    github('git/ref/heads/master'),
  ]);
  verifyAuthority(env, actor, permission, master);
}

async function main() {
  if (env.GITHUB_ACTIONS !== 'true' || env.GITHUB_EVENT_NAME !== 'workflow_dispatch')
    throw new Refusal('Only an explicit manual GitHub dispatch may execute this entry point.');
  const inputs = dispatchContext(env, JSON.parse(readFileSync(env.GITHUB_EVENT_PATH, 'utf8')));
  const publicKey =
    inputs.operation === 'apply' ? recoveryKey(env.TERRAFORM_RECOVERY_PUBLIC_KEY) : null;
  if (inputs.operation === 'apply' && (!env.RUNNER_TEMP || !env.GITHUB_OUTPUT))
    throw new Refusal('Apply requires the runner private recovery staging and output paths.');
  for (const name of [
    'GH_TOKEN',
    'NEON_API_KEY',
    'AWS_ACCESS_KEY_ID',
    'AWS_SECRET_ACCESS_KEY',
    'NEON_ORG_ID',
  ])
    if (!env[name]) throw new Refusal(`Missing protected CI input: ${name}.`);
  if (Object.keys(env).some((key) => /^(TF_CLI_ARGS|TF_LOG|TF_WORKSPACE|TF_VAR_)/.test(key)))
    throw new Refusal(
      'Ambient Terraform arguments, logging, workspace and variable overrides are prohibited.',
    );
  directory = mkdtempSync(join(tmpdir(), 'life-iac-'));
  chmodSync(directory, 0o700);
  await freshAuthority();
  const protection = await github('environments/hosted-infrastructure');
  const reviewers = protection.protection_rules?.find((rule) => rule.type === 'required_reviewers');
  const protectionNotice = reviewers
    ? 'Environment reviewer protection exists; inspect configured bypass/self-review settings.'
    : 'No environment required reviewers: explicit user dispatch is the approval boundary, not independent review.';
  if (
    JSON.parse(command('terraform', ['version', '-json'], 'Terraform version'))
      .terraform_version !== '1.14.0'
  )
    throw new Refusal('Use exactly Terraform 1.14.0 for plan and apply.');

  const sourceFiles = ['main.tf', 'versions.tf', '.terraform.lock.hcl', 'r2.backend.example.hcl'];
  const sourceDigest = sha256(
    Buffer.concat(
      sourceFiles.map((name) => {
        copyFileSync(join(modulePath, name), join(directory, name));
        return Buffer.concat([Buffer.from(`${name}\0`), readFileSync(join(modulePath, name))]);
      }),
    ),
  );
  const runPrefix = `${prefix}/ci/run-${env.GITHUB_RUN_ID}-attempt-1`;
  const original = getObject(`${prefix}/terraform.tfstate`, 'state-before.json', true);
  const state = stateSnapshot(original);
  putObject(
    `${runPrefix}/state-before.json`,
    privateFile(
      'state-backup.json',
      original ??
        JSON.stringify({ absent: true, source: env.GITHUB_SHA, runId: env.GITHUB_RUN_ID }),
    ),
  );

  // This is a private off-runner recovery copy, never a GitHub artifact.
  command(
    'terraform',
    ['init', '-backend-config=r2.backend.example.hcl', '-input=false', '-lockfile=readonly'],
    'Locked backend initialization',
  );
  if (command('terraform', ['workspace', 'show'], 'Workspace check').trim() !== 'default')
    throw new Refusal('Only the fixed default state workspace is permitted.');
  const planPath = join(directory, 'consumer.tfplan');
  if (inputs.operation === 'plan') {
    const variablesPath = privateFile(
      'approved.tfvars.json',
      JSON.stringify({
        provisioning_approved: true,
        free_quota_verified: true,
        neon_org_id: env.NEON_ORG_ID,
      }),
    );
    command(
      'terraform',
      [
        'plan',
        '-input=false',
        '-lock-timeout=60s',
        '-out=consumer.tfplan',
        `-var-file=${variablesPath}`,
      ],
      'Read-only saved plan',
    );
    const plan = JSON.parse(
      command('terraform', ['show', '-json', planPath], 'Private plan inspection'),
    );
    verifyPlan(plan, env.NEON_ORG_ID);
    const bytes = readFileSync(planPath);
    // Backend initialization/planning may initialize an empty state; bind its resulting lineage/serial.
    const plannedStateBytes = getObject(`${prefix}/terraform.tfstate`, 'state-planned.json', true);
    const plannedState = stateSnapshot(plannedStateBytes);
    putObject(
      `${runPrefix}/state-planned.json`,
      privateFile(
        'planned-state-backup.json',
        plannedStateBytes ??
          JSON.stringify({ absent: true, source: env.GITHUB_SHA, runId: env.GITHUB_RUN_ID }),
      ),
    );
    const manifest = {
      version: 1,
      runId: env.GITHUB_RUN_ID,
      attempt: 1,
      source: env.GITHUB_SHA,
      sourceDigest,
      organization: env.NEON_ORG_ID,
      planDigest: sha256(bytes),
      state: plannedState,
    };
    putObject(`${runPrefix}/consumer.tfplan`, planPath);
    putObject(`${runPrefix}/manifest.json`, privateFile('manifest.json', JSON.stringify(manifest)));
    appendFileSync(
      env.GITHUB_STEP_SUMMARY,
      [
        '## Reviewable consumer creation plan',
        '',
        `Source: \`${env.GITHUB_SHA}\``,
        `Plan run: \`${env.GITHUB_RUN_ID}\`, attempt: \`1\``,
        `Saved plan SHA-256: \`${manifest.planDigest}\``,
        '',
        `Only change: create \`neon_project.consumer\` (\`${projectName}\`).`,
        `Organization: \`${env.NEON_ORG_ID}\`; Oregon / PG17; database game_of_life; admin life_bootstrap.`,
        'Initial branch hosted-development; project min/max 0.25 CU; restore history 21600 seconds.',
        'Plan-default suspension sentinel 0 (expected Free default 300s); no configured primary_compute updater.',
        'No existing resources, imports, updates, deletes, identity changes or paid upgrade in the accepted plan.',
        'Review the immutable source/lockfile plus this allowlisted diff. Actual idle suspension and runtime isolation remain later gates.',
        'Saved plan and state backup remain private in the existing R2 consumer prefix, not GitHub artifacts/logs.',
        protectionNotice,
        '',
        'Nothing was applied. A separate USER-dispatched apply must name this run, source and digest within six hours.',
        'Do not rerun this run or let an agent dispatch apply on your behalf without separate explicit approval.',
        '',
      ].join('\n'),
    );
    return;
  }

  const [origin, currentRun] = await Promise.all([
    github(`actions/runs/${inputs.plan_run_id}`),
    github(`actions/runs/${env.GITHUB_RUN_ID}`),
  ]);
  verifyOrigin(origin, currentRun, inputs);
  const originPrefix = `${prefix}/ci/run-${inputs.plan_run_id}-attempt-1`;
  const manifest = JSON.parse(
    getObject(`${originPrefix}/manifest.json`, 'manifest.json').toString('utf8'),
  );
  const bytes = getObject(`${originPrefix}/consumer.tfplan`, 'consumer.tfplan');
  verifyManifest(
    manifest,
    {
      runId: inputs.plan_run_id,
      source: env.GITHUB_SHA,
      sourceDigest,
      organization: env.NEON_ORG_ID,
      planDigest: inputs.plan_sha256,
      state,
    },
    bytes,
  );
  verifyPlan(
    JSON.parse(
      command('terraform', ['show', '-json', planPath], 'Private approved plan inspection'),
    ),
    env.NEON_ORG_ID,
  );
  // Recheck head immediately before the only mutating command; Terraform also rejects stale saved state under lock.
  await freshAuthority();
  let applied = false;
  try {
    command(
      'terraform',
      ['apply', '-input=false', '-lock-timeout=60s', planPath],
      'Exact approved saved-plan apply',
    );
    applied = true;
  } finally {
    // A failed remote state write can leave newer ownership only in this local file.
    Object.assign(recovery, {
      source: env.GITHUB_SHA,
      runId: env.GITHUB_RUN_ID,
      runnerTemp: env.RUNNER_TEMP,
      output: env.GITHUB_OUTPUT,
    });
    preserveErroredState(
      directory,
      (file) => putObject(`${runPrefix}/errored.tfstate`, file),
      publicKey,
      recovery,
    );
    const after = getObject(`${prefix}/terraform.tfstate`, 'state-after.json', true);
    if (after) putObject(`${runPrefix}/state-after.tfstate`, join(directory, 'state-after.json'));
    else if (applied)
      throw new Refusal(
        'Apply returned success without recoverable remote state; operator investigation required.',
      );
  }
  appendFileSync(
    env.GITHUB_STEP_SUMMARY,
    [
      '## Approved consumer project apply completed',
      '',
      `Source: \`${env.GITHUB_SHA}\`; reviewed plan run: \`${inputs.plan_run_id}\` / attempt 1.`,
      `Applied saved-plan SHA-256: \`${inputs.plan_sha256}\`.`,
      protectionNotice,
      '',
      'No SQL, credential retrieval/reset, enrollment or application deployment ran.',
      'Inspect Neon Free tier, initial compute and actual 300-second idle suspension before proceeding.',
      'Retrieve nonsecret outputs through the protected operator path; never print state/plan/provider debug logs.',
      '',
    ].join('\n'),
  );
}

try {
  await main();
} catch (error) {
  // Only deliberately constructed messages escape; do not dump provider/API/plan exceptions.
  console.error(
    error instanceof Refusal
      ? error.message
      : 'Infrastructure operation failed; protected output withheld.',
  );
  process.exitCode = 1;
} finally {
  if (directory && !recovery.retainRecovery) rmSync(directory, { recursive: true, force: true });
}
