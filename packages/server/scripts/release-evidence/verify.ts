import { appendFile, readFile } from 'node:fs/promises';
import { EvidenceGitHub } from './github.js';
import {
  consumerRepository,
  databaseWorkflow,
  digest,
  object,
  parseJson,
  providerRepository,
  providerWorkflow,
  releaseWorkflow,
  requireEvidence,
  runId,
  sha,
  verifyDatabaseReport,
  verifyProviderReport,
} from './contracts.js';

export interface ReleaseRequest {
  sourceSha: string;
  providerSha: string;
  targetSha256: string;
  databaseRunId: string;
  providerRunId: string;
}

export function releaseContext(env: NodeJS.ProcessEnv, event: unknown): ReleaseRequest {
  const inputs = object(object(event).inputs);
  requireEvidence(
    env.GITHUB_ACTIONS === 'true' &&
      env.GITHUB_EVENT_NAME === 'workflow_dispatch' &&
      env.GITHUB_REPOSITORY === consumerRepository &&
      env.GITHUB_REF === 'refs/heads/master' &&
      env.GITHUB_WORKFLOW_REF === `${consumerRepository}/${releaseWorkflow}@refs/heads/master` &&
      env.GITHUB_WORKFLOW_SHA === env.GITHUB_SHA &&
      env.GITHUB_RUN_ATTEMPT === '1' &&
      env.GITHUB_ACTOR === env.GITHUB_TRIGGERING_ACTOR &&
      typeof env.GITHUB_ACTOR === 'string' &&
      Boolean(env.GITHUB_ACTOR) &&
      inputs.source_sha === env.GITHUB_SHA &&
      inputs.deploy_hosted === 'true' &&
      inputs.confirmation === 'DEPLOY' &&
      inputs.operator_attestations_verified === 'true' &&
      /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,159}$/.test(env.HOSTED_APPROVAL_REFERENCE ?? '') &&
      inputs.approval_reference === env.HOSTED_APPROVAL_REFERENCE,
    'CI preparation requires a fresh canonical owner-approved release revision and target.',
  );
  runId(env.GITHUB_RUN_ID);
  return {
    sourceSha: sha(inputs.source_sha),
    providerSha: sha(inputs.provider_source_sha),
    targetSha256: digest(inputs.target_sha256),
    databaseRunId: runId(inputs.database_run_id),
    providerRunId: runId(inputs.provider_run_id),
  };
}

export async function verifyReleaseEvidence(env: NodeJS.ProcessEnv = process.env): Promise<void> {
  requireEvidence(
    env.GITHUB_ACTIONS === 'true' &&
      env.GITHUB_REF === 'refs/heads/master' &&
      env.GITHUB_EVENT_NAME === 'workflow_dispatch' &&
      env.GITHUB_EVENT_PATH,
    'CI preparation requires the protected master CI release runner.',
  );
  const request = releaseContext(env, parseJson(await readFile(env.GITHUB_EVENT_PATH, 'utf8')));
  await verifyRequest(env, request, new EvidenceGitHub(env.GH_TOKEN ?? ''));
  requireEvidence(
    env.GITHUB_STEP_SUMMARY,
    'Release evidence requires the runner summary destination.',
  );
  await appendFile(
    env.GITHUB_STEP_SUMMARY,
    [
      '## Authenticated release prerequisites (not hosted acceptance)',
      '',
      `Release source: \`${request.sourceSha}\`; target SHA-256: \`${request.targetSha256}\`.`,
      `Database: https://github.com/${consumerRepository}/actions/runs/${request.databaseRunId}`,
      `Provider: https://github.com/${providerRepository}/actions/runs/${request.providerRunId}`,
      `Provider source: \`${request.providerSha}\`.`,
      'Fresh successful first attempts, canonical workflow IDs and archive digests matched exact source/target/config.',
      'Database verify is a current schema/grant check, not an authenticated chain of earlier SQL operations.',
      'Vault custody/runtime secret matching/policy adequacy remain owner attestations. Stage-F lifecycle acceptance remains separate.',
      '',
    ].join('\n'),
  );
}

export async function verifyRequest(
  env: NodeJS.ProcessEnv,
  request: ReleaseRequest,
  github: EvidenceGitHub,
): Promise<void> {
  const publicInputs = parseJson(env.HOSTED_INPUTS_JSON ?? '');
  const releaseRun = object(
    await github.metadata(consumerRepository, `actions/runs/${runId(env.GITHUB_RUN_ID)}`),
  );
  const workflow = object(
    await github.metadata(consumerRepository, 'actions/workflows/server-identity.yml'),
  );
  requireEvidence(
    object(releaseRun.repository).full_name === consumerRepository &&
      object(releaseRun.head_repository).full_name === consumerRepository &&
      String(releaseRun.id) === env.GITHUB_RUN_ID &&
      releaseRun.path === releaseWorkflow &&
      workflow.path === releaseWorkflow &&
      workflow.state === 'active' &&
      Number.isSafeInteger(workflow.id) &&
      releaseRun.workflow_id === workflow.id &&
      releaseRun.head_sha === request.sourceSha &&
      releaseRun.head_branch === 'master' &&
      releaseRun.event === 'workflow_dispatch' &&
      releaseRun.run_attempt === 1 &&
      releaseRun.status === 'in_progress' &&
      object(releaseRun.actor).login === env.GITHUB_ACTOR &&
      object(releaseRun.triggering_actor).login === env.GITHUB_ACTOR &&
      object(releaseRun.actor).id === object(releaseRun.triggering_actor).id,
    'Release run is not the canonical first-attempt reviewed dispatch.',
  );
  await github.authority(consumerRepository, releaseRun.actor);
  const database = {
    repository: consumerRepository,
    workflow: databaseWorkflow,
    sourceSha: request.sourceSha,
    runId: request.databaseRunId,
  };
  const provider = {
    repository: providerRepository,
    workflow: providerWorkflow,
    sourceSha: request.providerSha,
    runId: request.providerRunId,
  };
  requireEvidence(
    request.databaseRunId !== env.GITHUB_RUN_ID,
    'Release cannot supply its own database evidence.',
  );
  const [databaseReport, providerReport] = await Promise.all([
    github.report(database, 'master', 'hosted-database-evidence'),
    github.report(provider, 'main', 'hosted-provider-evidence'),
  ]);
  verifyDatabaseReport(databaseReport, database, request.targetSha256, publicInputs);
  const deploymentRun = verifyProviderReport(
    providerReport,
    provider,
    request.sourceSha,
    request.targetSha256,
    publicInputs,
  );
  requireEvidence(
    deploymentRun !== request.providerRunId,
    'Enrollment is not a provider deployment.',
  );
  await github.providerDeployment({
    repository: providerRepository,
    workflow: '.github/workflows/hosted-preparation.yml',
    sourceSha: request.providerSha,
    runId: deploymentRun,
  });
  // Recheck after downloads: a rerun or advancing master invalidates the release authorization.
  await Promise.all([
    github.successfulRun(database, 'master'),
    github.successfulRun(provider, 'main'),
    github.latestDispatch(database, 'master'),
    github.latestDispatch(provider, 'main'),
    github.latestDispatch(
      {
        repository: providerRepository,
        workflow: '.github/workflows/hosted-preparation.yml',
        sourceSha: request.providerSha,
        runId: deploymentRun,
      },
      'main',
    ),
  ]);
  const master = object(await github.metadata(consumerRepository, 'git/ref/heads/master'));
  requireEvidence(
    object(master.object).sha === request.sourceSha,
    'Current master moved; obtain a new source/target review and fresh evidence.',
  );
  const environment = object(
    await github.metadata(consumerRepository, 'environments/hosted-development'),
  );
  requireEvidence(
    Array.isArray(environment.protection_rules),
    'Environment policy could not be read.',
  );
  console.log(
    'Authenticated database/enrollment/isolation run evidence matched the reviewed release target. ' +
      'Vault custody, credential equivalence and policy adequacy remain owner attestations; ' +
      'hosted lifecycle acceptance is not established.',
  );
  console.log(
    environment.protection_rules.some((rule) => object(rule).type === 'required_reviewers')
      ? 'Environment reviewer rule exists; bypass/self-review and branch policy still require owner review.'
      : 'No environment reviewer rule: explicit authorized owner dispatch is the approval boundary.',
  );
}
