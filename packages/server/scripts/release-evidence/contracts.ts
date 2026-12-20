import { createHash } from 'node:crypto';
import { approvedIssuer, approvedOrigin, releaseInputs } from '../../cloudflare/src/release.js';

/** The GitHub repository, in `owner/name` form, that releases this app. */
export const consumerRepository = 'wintermuted/game-of-life';
/** The GitHub repository, in `owner/name` form, of the Player Character identity provider. */
export const providerRepository = 'wintermuted/player-character';
/** The path of the workflow that releases the hosted identity server. */
export const releaseWorkflow = '.github/workflows/server-identity.yml';
/** The path of the workflow that runs hosted database lifecycle operations. */
export const databaseWorkflow = '.github/workflows/hosted-database.yml';
/** The path of the provider repository's workflow that verifies the app's enrollment. */
export const providerWorkflow = '.github/workflows/hosted-enrollment.yml';
/** The maximum age of fresh evidence runs, in milliseconds (6 hours). */
export const freshnessMilliseconds = 6 * 60 * 60 * 1000;

/**
 * Asserts that a release evidence condition holds.
 *
 * @param condition - The value that must be truthy.
 * @param message - The error message, which must not contain protected values.
 * @throws `Error` with `message` if `condition` is falsy.
 */
export function requireEvidence(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

/**
 * Returns a value as a plain record after checking it is a non-null, non-array object.
 *
 * @throws `Error` if the value is not an object.
 */
export function object(value: unknown): Record<string, unknown> {
  requireEvidence(
    value !== null && typeof value === 'object' && !Array.isArray(value),
    'Evidence must be an object.',
  );
  return value as Record<string, unknown>;
}

/**
 * Parses JSON text without echoing its content in errors.
 *
 * @throws `Error` if the text is not valid JSON.
 */
export function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    throw new Error('Evidence or public inputs contain invalid JSON; content withheld.');
  }
}

/**
 * Returns a value as a record after checking it has exactly the given own keys.
 *
 * @param value - The value to check.
 * @param keys - The keys the object must have, with no others.
 * @returns The value as a record.
 * @throws `Error` if the value is not an object, or a key is missing or unrecognized.
 */
export function exact(value: unknown, keys: string[]): Record<string, unknown> {
  const result = object(value);
  requireEvidence(
    Object.keys(result).length === keys.length && keys.every((key) => Object.hasOwn(result, key)),
    'Evidence has missing or unrecognized fields.',
  );
  return result;
}

/**
 * Returns a value after checking it is a 40-character lowercase hex Git commit SHA.
 *
 * @throws `Error` if the value is not a valid SHA.
 */
export function sha(value: unknown): string {
  requireEvidence(typeof value === 'string' && /^[a-f0-9]{40}$/.test(value), 'Invalid source SHA.');
  return value;
}

/**
 * Returns a value after checking it is a 64-character lowercase hex SHA-256 digest.
 *
 * @throws `Error` if the value is not a valid digest.
 */
export function digest(value: unknown): string {
  requireEvidence(
    typeof value === 'string' && /^[a-f0-9]{64}$/.test(value),
    'Invalid target digest.',
  );
  return value;
}

/**
 * Returns a value after checking it is a positive decimal GitHub Actions run ID string.
 *
 * @throws `Error` if the value is not a valid run ID.
 */
export function runId(value: unknown): string {
  requireEvidence(typeof value === 'string' && /^[1-9]\d*$/.test(value), 'Invalid run ID.');
  return value;
}

/** Returns the lowercase hex SHA-256 digest of a string (as UTF-8) or buffer. */
export function sha256(value: string | Buffer): string {
  return createHash('sha256').update(value).digest('hex');
}

/** The inventoried Neon database target of the hosted app, as recorded by infrastructure. */
export interface DatabaseTarget {
  /** The Neon project ID. */
  projectId: string;
  /** The Neon branch ID, starting with `br-`. */
  branchId: string;
  /** The direct (non-pooler) endpoint host name. */
  directHost: string;
  /** The pooler endpoint host name that the runtime connects to. */
  pooledHost: string;
  /** The database name, always `game_of_life`. */
  database: string;
  /** The Neon organization ID, starting with `org-`. */
  organization: string;
  /** The ID of the infrastructure workflow run that recorded the target. */
  infrastructureRun: string;
  /** The commit SHA the infrastructure run used. */
  infrastructureSource: string;
  /** The commit SHA of this repository the target was verified against. */
  source: string;
  /** The SHA-256 digest of the infrastructure state. */
  stateDigest: string;
}

/**
 * Validates a value as an isolated consumer {@link DatabaseTarget}.
 *
 * @returns A copy of the target with only the known fields.
 * @throws `Error` if fields are missing or extra, or the hosts, IDs, database, SHAs or digest
 * are invalid.
 */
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

/** The authenticated workflow run that a piece of release evidence must come from. */
export interface EvidenceOrigin {
  /** The repository, in `owner/name` form. */
  repository: string;
  /** The workflow file path within the repository. */
  workflow: string;
  /** The commit SHA the run used. */
  sourceSha: string;
  /** The workflow run ID. */
  runId: string;
}

/**
 * Checks that an evidence report is version 1 and names the expected repository, workflow,
 * source SHA, run ID and first run attempt.
 *
 * @returns The report as a record.
 * @throws `Error` if the report is not an object or does not match `expected`.
 */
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

/**
 * Verifies a database readiness report against its run, the target digest and the public
 * release inputs.
 *
 * @param value - The parsed `evidence.json` report.
 * @param expected - The authenticated run the report must come from.
 * @param targetSha256 - The SHA-256 digest of the JSON-serialized database target.
 * @param publicInputs - The public release inputs, whose runtime `PGHOST`, `PGDATABASE` and
 * `PGUSER` must match the target.
 * @returns The verified database target.
 * @throws `Error` if the report fields, kind, schema version 4, digest, source or runtime
 * configuration differ.
 */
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

/**
 * Verifies a Player Character enrollment report against its run, this release and the public
 * release inputs.
 *
 * The report must confirm the approved issuer, origin, client ID, callback paths and hourly
 * deletion schedule, machine-probed project isolation and every owner attestation.
 *
 * @param value - The parsed `evidence.json` report.
 * @param expected - The authenticated provider run the report must come from.
 * @param consumerSha - The commit SHA of this repository being released.
 * @param targetSha256 - The SHA-256 digest of the database target.
 * @param publicInputs - The public release inputs.
 * @returns The run ID of the provider deployment the enrollment was verified against.
 * @throws `Error` if the report fields differ or any check or attestation fails.
 */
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

/**
 * Verifies a GitHub Actions run as a successful first attempt of the canonical active workflow,
 * dispatched manually by a user on the expected branch and source commit.
 *
 * @param value - The run from the GitHub REST API.
 * @param workflowValue - The run's workflow from the GitHub REST API.
 * @param expected - The repository, workflow path, source SHA and run ID the run must have.
 * @param branch - The branch the run must have used.
 * @param now - The current time, in milliseconds since the Unix epoch.
 * @param fresh - Whether the run must have been created within {@link freshnessMilliseconds}.
 * Defaults to `true`.
 * @returns The run as a record.
 * @throws `Error` if any identity, status, actor or freshness check fails.
 */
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
