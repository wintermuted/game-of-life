import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  acceptanceApproval,
  approvedOrigin,
  approvedIssuer,
} from './hosted-acceptance-contract.js';
import { approvedAuthorization, runHostedAcceptance } from './hosted-acceptance.js';
import {
  boardSnapshot,
  verifyEditorReplacement,
  verifyHostedBoards,
  type BoardApi,
} from './hosted-acceptance-boards.js';

const revision = 'a'.repeat(40);
const now = Date.parse('2026-12-10T12:00:00Z');
const approval = acceptanceApproval(
  {
    schemaVersion: 1,
    revision,
    origin: approvedOrigin,
    issuer: approvedIssuer,
    clientId: 'approved-client',
    approvalReference: 'test/approval',
    expiresAt: new Date(now + 600000).toISOString(),
    scopes: ['sign-in', 'private-boards', 'logout'],
    fixtures: ['a', 'b'].map((id) => ({
      fixtureId: `hosted-acceptance-${id}`,
      username: `hosted-acceptance-${id}`,
      subject: `subject-${id}`,
      userId: `consumer-${id}`,
      testOnly: true,
    })),
  },
  {
    revision,
    approvalReference: 'test/approval',
    execute: 'true',
    destructive: 'false',
    runAttempt: '1',
  },
  now,
);

test('requires exact enrolled authorization client, issuer endpoint, callback and PKCE', () => {
  const url = new URL(approvedIssuer + '/oauth2/authorize');
  for (const [key, value] of Object.entries({
    client_id: 'approved-client',
    redirect_uri: approvedOrigin + '/callback',
    response_type: 'code',
    scope: 'openid',
    code_challenge_method: 'S256',
    state: 'test-state',
    nonce: 'test-nonce',
    code_challenge: 'c'.repeat(43),
  }))
    url.searchParams.set(key, value);
  approvedAuthorization(url, approval);
  for (const [key, value] of [
    ['client_id', 'wrong-client'],
    ['redirect_uri', 'https://other.invalid/callback'],
    ['code_challenge_method', 'plain'],
    ['scope', 'openid email'],
  ]) {
    const changed = new URL(url);
    changed.searchParams.set(key, value);
    assert.throws(() => approvedAuthorization(changed, approval));
  }
  const duplicated = new URL(url);
  duplicated.searchParams.append('redirect_uri', approvedOrigin + '/callback');
  assert.throws(() => approvedAuthorization(duplicated, approval));
  const foreign = new URL(url);
  foreign.hostname = 'foreign.invalid';
  assert.throws(() => approvedAuthorization(foreign, approval));
});

test('missing approval refuses execution without starting a browser or accessing hosted services', async () => {
  const previous = process.env.HOSTED_ACCEPTANCE_APPROVAL;
  delete process.env.HOSTED_ACCEPTANCE_APPROVAL;
  try {
    await assert.rejects(runHostedAcceptance(), /approval|required|unavailable/i);
  } finally {
    if (previous !== undefined) process.env.HOSTED_ACCEPTANCE_APPROVAL = previous;
  }
});

const original = boardSnapshot({
  title: 'Disposable acceptance board',
  grid: { '0,0': '#abcdef' },
  rulesLocked: false,
  rules: Object.fromEntries(
    [
      'survival2',
      'survival3',
      'birth3',
      'birth6',
      'experimentalSpeciesCompetitionBirth',
      'experimentalSpeciesCompetitionDominantBirth',
      'experimentalSpeciesCompetitionTieBreakBirth',
      'death',
    ].map((id) => [id, { id, name: id, description: '', enabled: true }]),
  ),
});

test('board acceptance rejects cross-account leaks, stale overwrite and duplicate import receipts', async () => {
  for (const defect of [
    'none',
    'foreign-read',
    'foreign-list',
    'foreign-delete',
    'stale-write',
    'receipt',
    'empty-import',
    'wrong-import-snapshot',
    'unpersisted-import',
  ]) {
    let updated = false;
    let imports = 0;
    const importId = '12345678-1234-1234-1234-123456789abc';
    const importRecord = {
      ...original,
      title: original.title + ' import',
      id: importId,
      revision: 1,
    };
    const owner: BoardApi = async (path, method = 'GET', payload) => {
      if (path === '/api/boards/import') {
        imports++;
        if (imports > 2) return { status: 409, body: {} };
        return {
          status: 200,
          body:
            defect === 'empty-import'
              ? {}
              : {
                  ...importRecord,
                  ...(defect === 'receipt' && imports === 2
                    ? { id: '87654321-4321-4321-4321-cba987654321' }
                    : {}),
                  ...(defect === 'wrong-import-snapshot' ? { grid: {} } : {}),
                },
        };
      }
      if (path === `/api/boards/${importId}`)
        return { status: defect === 'unpersisted-import' ? 404 : 200, body: importRecord };
      if (method === 'PUT') {
        if (updated) return { status: defect === 'stale-write' ? 200 : 409, body: {} };
        updated = true;
        const data = payload as { snapshot: typeof original };
        return { status: 200, body: { ...data.snapshot, revision: 2 } };
      }
      return {
        status: 200,
        body: updated
          ? { ...original, title: original.title + ' updated', rulesLocked: true, revision: 2 }
          : { ...original, revision: 1 },
      };
    };
    const stranger: BoardApi = async (path, method = 'GET') => ({
      status:
        path === '/api/boards'
          ? 200
          : (defect === 'foreign-read' && method === 'GET') ||
              (defect === 'foreign-delete' && method === 'DELETE')
            ? 200
            : 404,
      body: path === '/api/boards' ? (defect === 'foreign-list' ? [{ id: 'fixture' }] : []) : {},
    });

    if (defect === 'none') await verifyHostedBoards(owner, stranger, 'fixture', original);
    else await assert.rejects(verifyHostedBoards(owner, stranger, 'fixture', original));
  }
});

test('editor load must replace a different grid, not merely report success', async () => {
  let grid: unknown = { '4,5': '#123456' };
  await assert.rejects(
    verifyEditorReplacement(
      async () => grid,
      async () => {},
      original.grid,
    ),
    /replace the editor/,
  );
  await verifyEditorReplacement(
    async () => grid,
    async () => {
      grid = original.grid;
    },
    original.grid,
  );
  await assert.rejects(
    verifyEditorReplacement(
      async () => grid,
      async () => {},
      original.grid,
    ),
    /different grid/,
  );
});
