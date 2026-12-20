import { createHash } from 'node:crypto';
import { approvedIssuer, approvedOrigin } from '../cloudflare/src/release.js';

export { approvedIssuer, approvedOrigin };

/** An allowlisted test-only Player Character account used by hosted acceptance. */
export interface AcceptanceFixture {
  /** The fixture ID, starting with `hosted-acceptance-`. */
  fixtureId: string;
  /** The sign-in username, starting with `hosted-acceptance-`. */
  username: string;
  /** The provider's subject identifier for the account. */
  subject: string;
  /** The consumer's opaque user ID for the account. */
  userId: string;
  /** Always `true`; marks the account as test-only. */
  testOnly: true;
}

/** The owner's approval to run hosted acceptance against one release revision. */
export interface AcceptanceApproval {
  /** The approval format version. */
  schemaVersion: 1;
  /** The commit SHA of the approved release. */
  revision: string;
  /** The approved public origin of the hosted app. */
  origin: typeof approvedOrigin;
  /** The approved Player Character issuer URL. */
  issuer: typeof approvedIssuer;
  /** The app's enrolled OIDC client ID. */
  clientId: string;
  /** The owner's approval reference, which the workflow input must repeat. */
  approvalReference: string;
  /** When the approval expires, as an ISO 8601 timestamp at most 24 hours ahead. */
  expiresAt: string;
  /** The approved acceptance scopes. */
  scopes: ['sign-in', 'private-boards', 'logout'];
  /** The two distinct fixture accounts, used as owner and stranger. */
  fixtures: [AcceptanceFixture, AcceptanceFixture];
}

/** The fixture passwords, keyed by fixture ID. */
export interface AcceptanceCredentials {
  /** The existing test-only password of the fixture with this ID. */
  [fixtureId: string]: { password: string };
}

/** The workflow inputs of a hosted acceptance run. */
export interface AcceptanceExecution {
  /** The commit SHA the run uses. */
  revision: string;
  /** The approval reference given when dispatching the run. */
  approvalReference: string;
  /** `'true'` to run the browser acceptance. */
  execute: string;
  /** Must be `'false'`; destructive acceptance is not available. */
  destructive: string;
  /** The GitHub Actions run attempt number, which must be `'1'`. */
  runAttempt: string;
}

/** Returns whether a value is a non-null, non-array object. */
function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** Returns whether an object has exactly the given own enumerable keys, in any order. */
function exact(value: Record<string, unknown>, keys: string[]): boolean {
  return Object.keys(value).sort().join(',') === [...keys].sort().join(',');
}

/** Returns whether a value is a non-empty string without leading or trailing whitespace. */
function text(value: unknown): value is string {
  return typeof value === 'string' && value.trim() === value && value.length > 0;
}

/**
 * Validates a hosted acceptance approval against the run's inputs.
 *
 * @param value - The parsed approval JSON.
 * @param execution - The run's workflow inputs.
 * @param now - The current time, in milliseconds since the Unix epoch. Defaults to `Date.now()`.
 * @returns A normalized copy of the approval.
 * @throws `Error` if the run is not an explicit, non-destructive first attempt.
 * @throws `Error` if the approval is malformed, expired, more than 24 hours from expiry or
 * doesn't match the run, origin, issuer or scopes.
 * @throws `Error` if the fixtures are not two distinct allowlisted test-only accounts.
 */
export function acceptanceApproval(
  value: unknown,
  execution: AcceptanceExecution,
  now: number = Date.now(),
): AcceptanceApproval {
  if (
    execution.execute !== 'true' ||
    execution.destructive !== 'false' ||
    execution.runAttempt !== '1'
  )
    throw new Error(
      'Explicit first-attempt browser approval is required; destructive execution is unavailable.',
    );
  if (
    !record(value) ||
    !exact(value, [
      'schemaVersion',
      'revision',
      'origin',
      'issuer',
      'clientId',
      'approvalReference',
      'expiresAt',
      'scopes',
      'fixtures',
    ]) ||
    value.schemaVersion !== 1 ||
    !text(value.revision) ||
    !/^[a-f0-9]{40}$/.test(value.revision) ||
    value.revision !== execution.revision ||
    value.origin !== approvedOrigin ||
    value.issuer !== approvedIssuer ||
    !text(value.clientId) ||
    !text(value.approvalReference) ||
    !/^[A-Za-z0-9._:/#-]{1,200}$/.test(value.approvalReference) ||
    value.approvalReference !== execution.approvalReference ||
    !text(value.expiresAt) ||
    !Number.isFinite(Date.parse(value.expiresAt)) ||
    Date.parse(value.expiresAt) <= now ||
    Date.parse(value.expiresAt) > now + 24 * 60 * 60 * 1000 ||
    JSON.stringify(value.scopes) !== JSON.stringify(['sign-in', 'private-boards', 'logout']) ||
    !Array.isArray(value.fixtures) ||
    value.fixtures.length !== 2
  )
    throw new Error('Missing, stale or mismatched protected hosted acceptance approval.');

  const fixtures = value.fixtures.map((fixture: unknown): AcceptanceFixture => {
    if (
      !record(fixture) ||
      !exact(fixture, ['fixtureId', 'username', 'subject', 'userId', 'testOnly']) ||
      fixture.testOnly !== true ||
      !text(fixture.fixtureId) ||
      !/^hosted-acceptance-[a-z0-9-]{1,50}$/.test(fixture.fixtureId) ||
      !text(fixture.username) ||
      !fixture.username.startsWith('hosted-acceptance-') ||
      !text(fixture.subject) ||
      !text(fixture.userId)
    )
      throw new Error('Only two explicitly allowlisted test-only fixtures may be used.');
    return {
      fixtureId: fixture.fixtureId,
      username: fixture.username,
      subject: fixture.subject,
      userId: fixture.userId,
      testOnly: true,
    };
  });
  for (const key of ['fixtureId', 'username', 'subject', 'userId'] as const) {
    if (fixtures[0][key] === fixtures[1][key])
      throw new Error('Isolation requires distinct approved subjects and consumer identities.');
  }
  return {
    schemaVersion: 1,
    revision: value.revision,
    origin: approvedOrigin,
    issuer: approvedIssuer,
    clientId: value.clientId,
    approvalReference: value.approvalReference,
    expiresAt: value.expiresAt,
    scopes: ['sign-in', 'private-boards', 'logout'],
    fixtures: [fixtures[0], fixtures[1]],
  };
}

/**
 * Validates the fixture passwords against an approval.
 *
 * @param value - The parsed credentials JSON.
 * @param approval - The validated approval.
 * @returns The password of each approved fixture, keyed by fixture ID.
 * @throws `Error` if the keys aren't exactly the approved fixture IDs.
 * @throws `Error` if an entry isn't an object with only a non-empty `password`.
 */
export function acceptanceCredentials(
  value: unknown,
  approval: AcceptanceApproval,
): AcceptanceCredentials {
  if (
    !record(value) ||
    !exact(
      value,
      approval.fixtures.map((fixture) => fixture.fixtureId),
    )
  )
    throw new Error('Credentials must match only the approved fixture identifiers.');
  const result: AcceptanceCredentials = {};
  for (const fixture of approval.fixtures) {
    const entry = value[fixture.fixtureId];
    if (!record(entry) || !exact(entry, ['password']) || !text(entry.password))
      throw new Error('Each approved fixture requires its existing test-only password.');
    result[fixture.fixtureId] = { password: entry.password };
  }
  return result;
}

/** Returns the lowercase hex SHA-256 digest of an approval's JSON serialization. */
export function approvalDigest(approval: AcceptanceApproval): string {
  return createHash('sha256').update(JSON.stringify(approval)).digest('hex');
}

/** The hosted behaviors that automated acceptance doesn't prove and that need other evidence. */
export const pendingHostedEvidence = [
  'Provider-attested issuer/subject to consumer userId mapping; browser sees opaque userId only.',
  'Real activity/renewal, idle and absolute expiry, rate limits and quota observations.',
  'Persistence across separately approved container replacement and genuine suspension.',
  'Genuine signed backchannel delivery, invalid signature and valid-token replay rejection.',
  'Separately approved destructive fixture driver with authoritative subject binding.',
  'Dedicated cleanup bearer, atomic purge and matching acknowledgment, retries and stale admission/write fencing.',
  'Hourly provider deletion scheduler and wake-time consumer pruning.',
  'Real local grants and bidirectional foreign-endpoint authentication denial.',
  'Neon/container sleep, retention, recovery window and protected recovery custody.',
] as const;
