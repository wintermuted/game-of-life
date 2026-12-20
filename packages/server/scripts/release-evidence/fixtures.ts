import { spawnSync } from 'node:child_process';
import {
  consumerRepository,
  databaseWorkflow,
  providerRepository,
  providerWorkflow,
  releaseWorkflow,
  sha256,
  type EvidenceOrigin,
} from './contracts.js';
import {
  approvedIssuer,
  approvedOrigin,
  knownAccount,
  workerName,
} from '../../cloudflare/src/release.js';

/** The fixed current time of the release evidence tests, in milliseconds since the Unix epoch. */
export const now = Date.parse('2026-12-10T23:00:00Z');
/** The fixture commit SHA of this repository. */
export const source = 'a'.repeat(40);
/** The fixture commit SHA of the provider repository. */
export const providerSource = 'b'.repeat(40);
/** The fixture GitHub user who dispatches every run. */
export const actor = { id: 9, login: 'test-owner', type: 'User' };
/** A valid fixture database target. */
export const target = {
  projectId: 'consumer-project',
  branchId: 'br-consumer',
  directHost: 'ep-consumer.us-west-2.aws.neon.tech',
  pooledHost: 'ep-consumer-pooler.us-west-2.aws.neon.tech',
  database: 'game_of_life',
  organization: 'org-example',
  infrastructureRun: '1',
  infrastructureSource: 'c'.repeat(40),
  source,
  stateDigest: 'd'.repeat(64),
};
/** The SHA-256 digest of the JSON-serialized fixture {@link target}. */
export const targetSha256 = sha256(JSON.stringify(target));
/** Valid fixture public release inputs that match the fixture {@link target}. */
export const inputs = {
  accountId: knownAccount,
  workerName,
  life: {
    GAME_OF_LIFE_ORIGIN: approvedOrigin,
    GAME_OF_LIFE_ISSUER: approvedIssuer,
    GAME_OF_LIFE_CLIENT_ID: 'test-enrolled-client',
    PGUSER: 'life_runtime',
    PGHOST: target.pooledHost,
    PGDATABASE: target.database,
  },
};
/** The fixture database workflow run that produced the database evidence. */
export const database: EvidenceOrigin = {
  repository: consumerRepository,
  workflow: databaseWorkflow,
  sourceSha: source,
  runId: '21',
};
/** The fixture provider workflow run that produced the enrollment evidence. */
export const provider: EvidenceOrigin = {
  repository: providerRepository,
  workflow: providerWorkflow,
  sourceSha: providerSource,
  runId: '22',
};
/** A valid fixture release request that names the fixture evidence runs. */
export const request = {
  sourceSha: source,
  providerSha: providerSource,
  targetSha256,
  databaseRunId: database.runId,
  providerRunId: provider.runId,
};
/** The fixture GitHub Actions environment variables of a valid release run. */
export const env = {
  GITHUB_ACTIONS: 'true',
  GITHUB_EVENT_NAME: 'workflow_dispatch',
  GITHUB_REPOSITORY: consumerRepository,
  GITHUB_REF: 'refs/heads/master',
  GITHUB_WORKFLOW_REF: `${consumerRepository}/${releaseWorkflow}@refs/heads/master`,
  GITHUB_WORKFLOW_SHA: source,
  GITHUB_SHA: source,
  GITHUB_RUN_ATTEMPT: '1',
  GITHUB_RUN_ID: '23',
  GITHUB_ACTOR: actor.login,
  GITHUB_TRIGGERING_ACTOR: actor.login,
  HOSTED_APPROVAL_REFERENCE: 'approved:release-1',
  HOSTED_INPUTS_JSON: JSON.stringify(inputs),
};
/** The fixture `workflow_dispatch` event payload of a valid release run. */
export const event = {
  inputs: {
    deploy_hosted: 'true',
    source_sha: source,
    provider_source_sha: providerSource,
    target_sha256: targetSha256,
    database_run_id: '21',
    provider_run_id: '22',
    confirmation: 'DEPLOY',
    approval_reference: env.HOSTED_APPROVAL_REFERENCE,
    operator_attestations_verified: 'true',
  },
};

/** Returns a new valid database readiness report for the fixture {@link database} run. */
export function databaseReport(): Record<string, unknown> {
  return {
    version: 1,
    kind: 'database',
    ...database,
    runAttempt: 1,
    targetSha256,
    target: structuredClone(target),
    schemaVersion: 4,
  };
}

/** Returns a new valid provider enrollment report for the fixture {@link provider} run. */
export function providerReport(): Record<string, unknown> {
  return {
    version: 1,
    kind: 'provider',
    ...provider,
    runAttempt: 1,
    operation: 'verify-enrollment',
    consumerSourceSha: source,
    consumerTargetSha256: targetSha256,
    issuer: approvedIssuer,
    origin: approvedOrigin,
    clientId: inputs.life.GAME_OF_LIFE_CLIENT_ID,
    paths: {
      callback: `${approvedOrigin}/callback`,
      logout: `${approvedOrigin}/logged-out`,
      backchannel: `${approvedOrigin}/backchannel`,
      cleanup: `${approvedOrigin}/api/account-cleanup`,
    },
    deletionCron: '0 * * * *',
    providerDeploymentRunId: '24',
    isolation: { ownProjectQueries: true, foreignAuthenticationRejected: true },
    attestations: {
      credentialIsolationVerified: true,
      lifecycleMigrationAndGrantsVerified: true,
      credentialHandoffVerified: true,
    },
  };
}

/**
 * Returns an active GitHub workflow API object for a workflow path, with ID `71` for the
 * database workflow and `72` for any other.
 */
export function workflow(path: string): Record<string, unknown> {
  return { id: path === databaseWorkflow ? 71 : 72, path, state: 'active' };
}

/**
 * Returns a successful, completed first-attempt GitHub workflow run API object for a run,
 * created 30 minutes before {@link now}.
 *
 * @param origin - The repository, workflow, source SHA and run ID of the run.
 * @param branch - The run's branch. Defaults to `master`.
 * @returns The run, dispatched by the fixture {@link actor}.
 */
export function run(origin: EvidenceOrigin, branch = 'master'): Record<string, unknown> {
  return {
    id: Number(origin.runId),
    workflow_id: workflow(origin.workflow).id,
    path: origin.workflow,
    repository: { id: 17, full_name: origin.repository },
    head_repository: { id: 17, full_name: origin.repository },
    head_sha: origin.sourceSha,
    head_branch: branch,
    event: 'workflow_dispatch',
    run_attempt: 1,
    status: 'completed',
    conclusion: 'success',
    actor,
    triggering_actor: actor,
    created_at: new Date(now - 1800000).toISOString(),
    updated_at: new Date(now - 1200000).toISOString(),
  };
}

/**
 * Creates a deflated ZIP archive in memory with a Python subprocess.
 *
 * @param entries - The file name and text content of each entry, in order.
 * @returns The archive bytes.
 * @throws `Error` if Python is unavailable or fails.
 */
export function zip(entries: Array<[string, string]>): Buffer {
  const result = spawnSync(
    process.platform === 'win32' ? 'python' : 'python3',
    [
      '-c',
      'import io,json,sys,zipfile; b=io.BytesIO(); z=zipfile.ZipFile(b,"w",zipfile.ZIP_DEFLATED); ' +
        '[z.writestr(n,v) for n,v in json.load(sys.stdin)]; z.close(); sys.stdout.buffer.write(b.getvalue())',
    ],
    { input: JSON.stringify(entries), maxBuffer: 128 * 1024 },
  );
  if (result.error || result.status !== 0) throw new Error('Test ZIP fixture requires Python.');
  return result.stdout;
}

/**
 * Returns fake GitHub REST API responses for a valid release, keyed by request path and query
 * after `https://api.github.com`, such as `/repos/owner/name/actions/runs/21`.
 *
 * Values are JSON-compatible objects, or a `Buffer` for artifact ZIP downloads. The responses
 * cover the database and provider evidence runs and artifacts, the provider deployment run,
 * the current release run and the consumer repository's branch and environment.
 */
export function apiFixture(): Map<string, unknown> {
  const routes = new Map<string, unknown>();
  const add = (repository: string, path: string, value: unknown): void => {
    routes.set(`/repos/${repository}/${path}`, value);
  };
  for (const [origin, branch, report, name] of [
    [database, 'master', databaseReport(), 'hosted-database-evidence'],
    [provider, 'main', providerReport(), 'hosted-provider-evidence'],
  ] as const) {
    const bytes = zip([['evidence.json', JSON.stringify(report)]]);
    add(origin.repository, `actions/runs/${origin.runId}`, run(origin, branch));
    add(
      origin.repository,
      `actions/workflows/${origin.workflow.split('/').at(-1)}`,
      workflow(origin.workflow),
    );
    add(
      origin.repository,
      `actions/workflows/${origin.workflow.split('/').at(-1)}/runs?branch=${branch}&event=workflow_dispatch&per_page=1`,
      { total_count: 1, workflow_runs: [{ id: Number(origin.runId) }] },
    );
    add(origin.repository, `actions/runs/${origin.runId}/artifacts?per_page=100`, {
      total_count: 1,
      artifacts: [
        {
          id: 501,
          name,
          expired: false,
          digest: `sha256:${sha256(bytes)}`,
          created_at: new Date(now - 1500000).toISOString(),
          expires_at: new Date(now + 86400000).toISOString(),
          workflow_run: {
            id: Number(origin.runId),
            head_sha: origin.sourceSha,
            head_branch: branch,
            repository_id: 17,
            head_repository_id: 17,
          },
        },
      ],
    });
    add(origin.repository, 'actions/artifacts/501/zip', bytes);
    add(origin.repository, `collaborators/${actor.login}/permission`, {
      permission: 'write',
      user: actor,
    });
  }
  const deployment = {
    repository: providerRepository,
    workflow: '.github/workflows/hosted-preparation.yml',
    sourceSha: providerSource,
    runId: '24',
  };
  add(providerRepository, 'actions/runs/24', {
    ...run(deployment, 'main'),
    created_at: new Date(now - 7 * 86400000).toISOString(),
    updated_at: new Date(now - 7 * 86400000 + 60000).toISOString(),
  });
  add(
    providerRepository,
    'actions/workflows/hosted-preparation.yml',
    workflow(deployment.workflow),
  );
  add(
    providerRepository,
    'actions/workflows/hosted-preparation.yml/runs?branch=main&event=workflow_dispatch&per_page=1',
    { total_count: 1, workflow_runs: [{ id: 24 }] },
  );
  add(providerRepository, 'actions/runs/24/attempts/1/jobs?per_page=100', {
    total_count: 1,
    jobs: [
      {
        name: 'deploy',
        run_id: 24,
        run_attempt: 1,
        head_sha: providerSource,
        status: 'completed',
        conclusion: 'success',
        started_at: new Date(now - 7 * 86400000).toISOString(),
        completed_at: new Date(now - 7 * 86400000 + 60000).toISOString(),
        steps: [
          {
            name: 'Build and deploy the approved release',
            status: 'completed',
            conclusion: 'success',
          },
        ],
      },
    ],
  });
  add(consumerRepository, 'actions/runs/23', {
    ...run({
      repository: consumerRepository,
      workflow: releaseWorkflow,
      sourceSha: source,
      runId: '23',
    }),
    status: 'in_progress',
    conclusion: null,
  });
  add(consumerRepository, 'actions/workflows/server-identity.yml', workflow(releaseWorkflow));
  add(consumerRepository, 'git/ref/heads/master', { object: { sha: source } });
  add(consumerRepository, 'environments/hosted-development', { protection_rules: [] });
  return routes;
}
