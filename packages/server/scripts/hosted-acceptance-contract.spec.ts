import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  acceptanceApproval,
  acceptanceCredentials,
  approvalDigest,
  approvedIssuer,
  approvedOrigin,
  type AcceptanceExecution,
} from './hosted-acceptance-contract.js';

const now = Date.parse('2026-12-10T12:00:00Z');
const revision = 'a'.repeat(40);
function fixture(): Record<string, unknown> {
  return {
    schemaVersion: 1,
    revision,
    origin: approvedOrigin,
    issuer: approvedIssuer,
    clientId: 'approved-client',
    approvalReference: 'operator/acceptance-1',
    expiresAt: new Date(now + 600000).toISOString(),
    scopes: ['sign-in', 'private-boards', 'logout'],
    fixtures: ['a', 'b'].map((id) => ({
      fixtureId: `hosted-acceptance-${id}`,
      username: `hosted-acceptance-${id}`,
      subject: `subject-${id}`,
      userId: `consumer-${id}`,
      testOnly: true,
    })),
  };
}
const execution: AcceptanceExecution = {
  revision,
  approvalReference: 'operator/acceptance-1',
  execute: 'true',
  destructive: 'false',
  runAttempt: '1',
};

test('binds two existing test-only fixtures to immutable source, exact targets and approval', () => {
  const approved = acceptanceApproval(fixture(), execution, now);
  assert.equal(approvalDigest(approved).length, 64);
  const credentials = {
    'hosted-acceptance-a': { password: 'disposable-a' },
    'hosted-acceptance-b': { password: 'disposable-b' },
  };
  assert.deepStrictEqual(acceptanceCredentials(credentials, approved), credentials);
});

test('rejects destructive scope, retries, missing consent and mismatched source before I/O', () => {
  for (const change of [
    { execute: 'false' },
    { destructive: 'true' },
    { runAttempt: '2' },
    { revision: 'b'.repeat(40) },
    { approvalReference: 'different' },
  ]) {
    assert.throws(() => acceptanceApproval(fixture(), { ...execution, ...change }, now));
  }
});

test('rejects stale approvals, foreign targets, extra properties and arbitrary account scopes', () => {
  for (const change of [
    { expiresAt: new Date(now).toISOString() },
    { expiresAt: new Date(now + 86400001).toISOString() },
    { expiresAt: 'invalid' },
    { origin: 'https://other.example.com' },
    { issuer: approvedIssuer + '/' },
    { account: 'real-user' },
    { scopes: ['sign-in', 'private-boards', 'logout', 'delete-account'] },
    { fixtures: [] },
  ]) {
    assert.throws(() => acceptanceApproval({ ...fixture(), ...change }, execution, now));
  }
});

test('rejects shared subjects, unmarked accounts and credentials outside the fixture allowlist', () => {
  const base = fixture();
  const fixtures = base.fixtures as Record<string, unknown>[];
  for (const change of [
    { subject: fixtures[0].subject },
    { userId: fixtures[0].userId },
    { testOnly: false },
    { username: 'ordinary-user' },
    { fixtureId: 'arbitrary-user' },
  ]) {
    assert.throws(() =>
      acceptanceApproval(
        {
          ...base,
          fixtures: [fixtures[0], { ...fixtures[1], ...change }],
        },
        execution,
        now,
      ),
    );
  }
  const approved = acceptanceApproval(base, execution, now);
  for (const credentials of [
    {},
    { arbitrary: { password: 'secret' } },
    {
      'hosted-acceptance-a': { password: 'a' },
      'hosted-acceptance-b': { password: 'b', reset: true },
    },
  ])
    assert.throws(() => acceptanceCredentials(credentials, approved));
});
