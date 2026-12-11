import { spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { bucket, endpoint, prefix, Refusal, verifyAuthority } from '../ci/guards.mjs';
import {
  requireCondition,
  targetFromState,
  verifyInfrastructureRun,
  verifyInventory,
} from './guards.mjs';

async function request(url, token) {
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok)
    throw new Refusal('Protected inventory/authority request failed; response withheld.');
  return response.json();
}

export function github(env, path) {
  return request(`https://api.github.com/repos/wintermuted/game-of-life/${path}`, env.GH_TOKEN);
}

export async function freshAuthority(env) {
  const [actor, permission, master] = await Promise.all([
    request(`https://api.github.com/users/${encodeURIComponent(env.GITHUB_ACTOR)}`, env.GH_TOKEN),
    github(env, `collaborators/${encodeURIComponent(env.GITHUB_ACTOR)}/permission`),
    github(env, 'git/ref/heads/master'),
  ]);
  verifyAuthority(env, actor, permission, master);
}

function stateObject(env, directory, key, filename) {
  const destination = join(directory, filename);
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
    { env, encoding: 'utf8', timeout: 30000, maxBuffer: 1024 * 1024 },
  );
  requireCondition(
    !result.error && result.status === 0,
    'Protected R2 ownership snapshot unavailable. No empty-state fallback, retries or provisioning.',
  );
  chmodSync(destination, 0o600);
  return readFileSync(destination);
}

export async function listInventory(neon, path, key, nextKey = 'next') {
  const items = [];
  let cursor;
  const seen = new Set();
  for (let page = 0; page < 20; page++) {
    const url = new URL(path, 'https://console.neon.tech/api/v2/');
    if (cursor) url.searchParams.set('cursor', cursor);
    const data = await neon(url.href);
    requireCondition(
      Array.isArray(data[key]) && !data.unavailable_project_ids?.length,
      'Neon inventory is incomplete or contains unavailable projects.',
    );
    items.push(...data[key]);
    cursor = data.pagination?.[nextKey];
    if (!cursor || data[key].length === 0) return items;
    requireCondition(
      typeof cursor === 'string' && !seen.has(cursor),
      'Inventory pagination did not advance.',
    );
    seen.add(cursor);
  }
  throw new Refusal('Inventory exceeded the bounded pagination limit; reconcile manually.');
}

export async function inventory(env, inputs) {
  for (const name of [
    'GH_TOKEN',
    'NEON_API_KEY',
    'NEON_ORG_ID',
    'AWS_ACCESS_KEY_ID',
    'AWS_SECRET_ACCESS_KEY',
    'RUNNER_TEMP',
  ]) {
    requireCondition(Boolean(env[name]), `Missing protected inventory input: ${name}.`);
  }
  const run = await github(env, `actions/runs/${inputs.infrastructure_run_id}`);
  verifyInfrastructureRun(run, inputs.infrastructure_run_id);
  const directory = mkdtempSync(join(env.RUNNER_TEMP, 'life-db-inventory-'));
  chmodSync(directory, 0o700);
  let target;
  try {
    target = targetFromState(
      stateObject(env, directory, `${prefix}/terraform.tfstate`, 'current.json'),
      stateObject(
        env,
        directory,
        `${prefix}/ci/run-${run.id}-attempt-1/state-after.tfstate`,
        'applied.json',
      ),
      env.NEON_ORG_ID,
      run,
      env.GITHUB_SHA,
    );
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
  const neon = (url) => request(url, env.NEON_API_KEY);
  const projectPath = `projects/${encodeURIComponent(target.projectId)}`;
  const [organization, projects, branches, endpoints, databases] = await Promise.all([
    neon(
      `https://console.neon.tech/api/v2/organizations/${encodeURIComponent(target.organization)}`,
    ),
    listInventory(
      neon,
      `projects?org_id=${encodeURIComponent(target.organization)}&limit=400`,
      'projects',
      'cursor',
    ),
    listInventory(neon, `${projectPath}/branches?limit=100`, 'branches'),
    neon(`https://console.neon.tech/api/v2/${projectPath}/endpoints`).then(
      (data) => data.endpoints,
    ),
    neon(
      `https://console.neon.tech/api/v2/${projectPath}/branches/${encodeURIComponent(target.branchId)}/databases`,
    ).then((data) => data.databases),
  ]);
  verifyInventory(target, { organization, projects, branches, endpoints, databases });
  return target;
}
