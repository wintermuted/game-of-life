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

/** The release inputs of a hosted identity server release dispatch. */
export interface ReleaseRequest {
  /** The commit SHA of this repository being released. */
  sourceSha: string;
  /** The commit SHA of the provider repository that verified the enrollment. */
  providerSha: string;
  /** The SHA-256 digest of the reviewed database target. */
  targetSha256: string;
  /** The ID of the database workflow run whose evidence the release uses. */
  databaseRunId: string;
  /** The ID of the provider enrollment workflow run whose evidence the release uses. */
  providerRunId: string;
}

/**
 * Validates the GitHub Actions environment and `workflow_dispatch` inputs of a release run.
 *
 * The run must be a first-attempt manual dispatch of the release workflow on `master`, with
 * deployment confirmed, operator attestations verified and an approval reference that matches
 * `HOSTED_APPROVAL_REFERENCE`.
 *
 * @param env - The process environment.
 * @param event - The parsed GitHub event payload.
 * @returns The validated release request.
 * @throws `Error` if the environment or inputs aren't those of an approved release dispatch.
 */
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

/**
 * Verifies the release evidence for the current CI release run and appends a summary to the
 * GitHub step summary file.
 *
 * Reads the event from `GITHUB_EVENT_PATH`, uses `GH_TOKEN` and `PROVIDER_EVIDENCE_READ_TOKEN`
 * to read GitHub, and writes to `GITHUB_STEP_SUMMARY`.
 *
 * @param env - The process environment. Defaults to `process.env`.
 * @throws `Error` if the run is not a protected `master` dispatch, the evidence doesn't verify or
 * `GITHUB_STEP_SUMMARY` is unset.
 */
export async function verifyReleaseEvidence(env: NodeJS.ProcessEnv = process.env): Promise<void> {
  requireEvidence(
    env.GITHUB_ACTIONS === 'true' &&
      env.GITHUB_REF === 'refs/heads/master' &&
      env.GITHUB_EVENT_NAME === 'workflow_dispatch' &&
      env.GITHUB_EVENT_PATH,
    'CI preparation requires the protected master CI release runner.',
  );
  const request = releaseContext(env, parseJson(await readFile(env.GITHUB_EVENT_PATH, 'utf8')));
  await verifyRequest(
    env,
    request,
    new EvidenceGitHub({
      consumer: env.GH_TOKEN ?? '',
      provider: env.PROVIDER_EVIDENCE_READ_TOKEN ?? '',
    }),
  );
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

/**
 * Verifies a release request against the current release run and the database, provider
 * enrollment and provider deployment evidence on GitHub, and logs the result.
 *
 * After the evidence is downloaded, the runs are rechecked to still be the latest successful
 * dispatches, and `master` must still point at the release source.
 *
 * @param env - The process environment, which supplies `HOSTED_INPUTS_JSON`,
 * `GITHUB_RUN_ID` and `GITHUB_ACTOR`.
 * @param request - The validated release request.
 * @param github - The GitHub client used to read evidence.
 * @throws `Error` if any run, report, deployment, branch or environment check fails.
 */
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
  const deployment = {
    repository: providerRepository,
    workflow: '.github/workflows/hosted-preparation.yml',
    sourceSha: request.providerSha,
    runId: deploymentRun,
  };
  await github.providerDeployment(deployment);
  // Recheck after downloads: a rerun or advancing master invalidates the release authorization.
  await Promise.all([
    github.successfulRun(database, 'master'),
    github.successfulRun(provider, 'main'),
    github.successfulRun(deployment, 'main', false),
    github.latestDispatch(database, 'master'),
    github.latestDispatch(provider, 'main'),
    github.latestDispatch(deployment, 'main'),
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
