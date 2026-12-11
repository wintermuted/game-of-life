import { createHash } from 'node:crypto';
import { approvedIssuer, approvedOrigin } from '../cloudflare/src/release.js';

export { approvedIssuer, approvedOrigin };

export interface AcceptanceFixture {
  fixtureId: string;
  username: string;
  subject: string;
  userId: string;
  testOnly: true;
}

export interface AcceptanceApproval {
  schemaVersion: 1;
  revision: string;
  origin: typeof approvedOrigin;
  issuer: typeof approvedIssuer;
  clientId: string;
  approvalReference: string;
  expiresAt: string;
  scopes: ['sign-in', 'private-boards', 'logout'];
  fixtures: [AcceptanceFixture, AcceptanceFixture];
}

export interface AcceptanceCredentials {
  [fixtureId: string]: { password: string };
}

export interface AcceptanceExecution {
  revision: string;
  approvalReference: string;
  execute: string;
  destructive: string;
  runAttempt: string;
}

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function exact(value: Record<string, unknown>, keys: string[]): boolean {
  return Object.keys(value).sort().join(',') === [...keys].sort().join(',');
}

function text(value: unknown): value is string {
  return typeof value === 'string' && value.trim() === value && value.length > 0;
}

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

export function approvalDigest(approval: AcceptanceApproval): string {
  return createHash('sha256').update(JSON.stringify(approval)).digest('hex');
}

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
