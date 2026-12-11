import { createHash } from 'node:crypto';
import { approvedIssuer, approvedOrigin, releaseInputs } from '../../cloudflare/src/release.js';

export const consumerRepository = 'wintermuted/game-of-life';
export const providerRepository = 'wintermuted/player-character';
export const releaseWorkflow = '.github/workflows/server-identity.yml';
export const databaseWorkflow = '.github/workflows/hosted-database.yml';
export const providerWorkflow = '.github/workflows/hosted-enrollment.yml';
export const freshnessMilliseconds = 6 * 60 * 60 * 1000;

export function requireEvidence(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

export function object(value: unknown): Record<string, unknown> {
  requireEvidence(
    value !== null && typeof value === 'object' && !Array.isArray(value),
    'Evidence must be an object.',
  );
  return value as Record<string, unknown>;
}

export function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    throw new Error('Evidence or public inputs contain invalid JSON; content withheld.');
  }
}

export function exact(value: unknown, keys: string[]): Record<string, unknown> {
  const result = object(value);
  requireEvidence(
    Object.keys(result).length === keys.length && keys.every((key) => Object.hasOwn(result, key)),
    'Evidence has missing or unrecognized fields.',
  );
  return result;
}

export function sha(value: unknown): string {
  requireEvidence(typeof value === 'string' && /^[a-f0-9]{40}$/.test(value), 'Invalid source SHA.');
  return value;
}

export function digest(value: unknown): string {
  requireEvidence(
    typeof value === 'string' && /^[a-f0-9]{64}$/.test(value),
    'Invalid target digest.',
  );
  return value;
}

export function runId(value: unknown): string {
  requireEvidence(typeof value === 'string' && /^[1-9]\d*$/.test(value), 'Invalid run ID.');
  return value;
}

export function sha256(value: string | Buffer): string {
  return createHash('sha256').update(value).digest('hex');
}

export interface DatabaseTarget {
  projectId: string;
  branchId: string;
  directHost: string;
  pooledHost: string;
  database: string;
  organization: string;
  infrastructureRun: string;
  infrastructureSource: string;
  source: string;
  stateDigest: string;
}

export function databaseTarget(value: unknown): DatabaseTarget {
  const item = exact(value, [
    'projectId',
    'branchId',
    'directHost',
    'pooledHost',
    'database',
    'organization',
    'infrastructureRun',
    'infrastructureSource',
    'source',
    'stateDigest',
  ]);
  requireEvidence(
    typeof item.projectId === 'string' &&
      /^[a-z0-9]+(?:-[a-z0-9]+)+$/.test(item.projectId) &&
      typeof item.branchId === 'string' &&
      /^br-[a-z0-9-]+$/.test(item.branchId) &&
      typeof item.directHost === 'string' &&
      /^ep-[a-z0-9-]+\.[a-z0-9.-]+\.aws\.neon\.tech$/.test(item.directHost) &&
      !item.directHost.split('.')[0].endsWith('-pooler') &&
      item.pooledHost === item.directHost.replace('.', '-pooler.') &&
      item.database === 'game_of_life' &&
      typeof item.organization === 'string' &&
      /^org-[a-z0-9-]+$/.test(item.organization),
    'Evidence does not identify an isolated consumer database target.',
  );
  return {
    projectId: item.projectId,
    branchId: item.branchId,
    directHost: item.directHost,
    pooledHost: String(item.pooledHost),
    database: item.database,
    organization: item.organization,
    infrastructureRun: runId(item.infrastructureRun),
    infrastructureSource: sha(item.infrastructureSource),
    source: sha(item.source),
    stateDigest: digest(item.stateDigest),
  };
}

export interface EvidenceOrigin {
  repository: string;
  workflow: string;
  sourceSha: string;
  runId: string;
}

function envelope(value: unknown, expected: EvidenceOrigin): Record<string, unknown> {
  const report = object(value);
  requireEvidence(
    report.version === 1 &&
      report.repository === expected.repository &&
      report.workflow === expected.workflow &&
      report.sourceSha === expected.sourceSha &&
      report.runId === expected.runId &&
      report.runAttempt === 1,
    'Evidence report does not match its authenticated run.',
  );
  return report;
}

export function verifyDatabaseReport(
  value: unknown,
  expected: EvidenceOrigin,
  targetSha256: string,
  publicInputs: unknown,
): DatabaseTarget {
  const report = envelope(value, expected);
  exact(report, [
    'version',
    'kind',
    'repository',
    'workflow',
    'sourceSha',
    'runId',
    'runAttempt',
    'targetSha256',
    'target',
    'schemaVersion',
  ]);
  const target = databaseTarget(report.target);
  const input = releaseInputs(publicInputs);
  requireEvidence(
    report.kind === 'database' &&
      report.schemaVersion === 4 &&
      report.targetSha256 === digest(targetSha256) &&
      sha256(JSON.stringify(target)) === targetSha256 &&
      target.source === expected.sourceSha &&
      target.pooledHost === input.life.PGHOST &&
      target.database === input.life.PGDATABASE &&
      input.life.PGUSER === 'life_runtime',
    'Database readiness source, schema, target digest or runtime configuration differs.',
  );
  return target;
}

export function verifyProviderReport(
  value: unknown,
  expected: EvidenceOrigin,
  consumerSha: string,
  targetSha256: string,
  publicInputs: unknown,
): string {
  const report = envelope(value, expected);
  exact(report, [
    'version',
    'kind',
    'repository',
    'workflow',
    'sourceSha',
    'runId',
    'runAttempt',
    'operation',
    'consumerSourceSha',
    'consumerTargetSha256',
    'issuer',
    'origin',
    'clientId',
    'paths',
    'deletionCron',
    'providerDeploymentRunId',
    'isolation',
    'attestations',
  ]);
  const input = releaseInputs(publicInputs);
  const paths = exact(report.paths, ['callback', 'logout', 'backchannel', 'cleanup']);
  const isolation = exact(report.isolation, ['ownProjectQueries', 'foreignAuthenticationRejected']);
  const attestations = exact(report.attestations, [
    'credentialIsolationVerified',
    'lifecycleMigrationAndGrantsVerified',
    'credentialHandoffVerified',
  ]);
  requireEvidence(
    report.kind === 'provider' &&
      report.operation === 'verify-enrollment' &&
      report.consumerSourceSha === consumerSha &&
      report.consumerTargetSha256 === targetSha256 &&
      report.issuer === approvedIssuer &&
      report.origin === approvedOrigin &&
      report.clientId === input.life.GAME_OF_LIFE_CLIENT_ID &&
      paths.callback === `${approvedOrigin}/callback` &&
      paths.logout === `${approvedOrigin}/logged-out` &&
      paths.backchannel === `${approvedOrigin}/backchannel` &&
      paths.cleanup === `${approvedOrigin}/api/account-cleanup` &&
      report.deletionCron === '0 * * * *' &&
      isolation.ownProjectQueries === true &&
      isolation.foreignAuthenticationRejected === true &&
      Object.values(attestations).every((item) => item === true),
    'Provider enrollment, machine-probed isolation or explicit owner attestations are incomplete.',
  );
  return runId(report.providerDeploymentRunId);
}

export function verifyRun(
  value: unknown,
  workflowValue: unknown,
  expected: EvidenceOrigin,
  branch: string,
  now: number,
  fresh = true,
): Record<string, unknown> {
  const run = object(value);
  const workflow = object(workflowValue);
  const actor = object(run.actor);
  const trigger = object(run.triggering_actor);
  const created = Date.parse(String(run.created_at));
  const updated = Date.parse(String(run.updated_at));
  requireEvidence(
    Number.isSafeInteger(workflow.id) &&
      workflow.path === expected.workflow &&
      workflow.state === 'active' &&
      run.workflow_id === workflow.id &&
      run.path === expected.workflow &&
      String(run.id) === expected.runId &&
      object(run.repository).full_name === expected.repository &&
      object(run.head_repository).full_name === expected.repository &&
      run.head_sha === expected.sourceSha &&
      run.head_branch === branch &&
      run.event === 'workflow_dispatch' &&
      run.run_attempt === 1 &&
      run.status === 'completed' &&
      run.conclusion === 'success' &&
      actor.type === 'User' &&
      typeof actor.login === 'string' &&
      Number.isSafeInteger(actor.id) &&
      trigger.id === actor.id &&
      trigger.login === actor.login &&
      Number.isFinite(created) &&
      created <= updated &&
      updated <= now &&
      (!fresh || now - created <= freshnessMilliseconds),
    'Canonical workflow identity, successful first attempt, authorized dispatch or freshness failed.',
  );
  return run;
}
