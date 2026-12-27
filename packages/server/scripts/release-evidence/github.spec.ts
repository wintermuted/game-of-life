import assert from 'node:assert/strict';
import { test } from 'node:test';
import { artifactJson } from './archive.js';
import { consumerRepository, object, providerRepository, sha256 } from './contracts.js';
import { EvidenceGitHub } from './github.js';
import { verifyRequest } from './verify.js';
import { apiFixture, database, env, now, request, zip } from './fixtures.js';

function fetcher(routes: Map<string, unknown>): typeof fetch {
  return async (input, options): Promise<Response> => {
    const url = new URL(String(input));
    assert.equal(url.origin, 'https://api.github.com');
    assert.equal(options?.redirect, 'manual');
    assert.equal(
      new Headers(options?.headers).get('authorization'),
      url.pathname.startsWith(`/repos/${providerRepository}/`)
        ? 'Bearer test-provider-token'
        : 'Bearer test-consumer-token',
    );
    const value = routes.get(url.pathname + url.search);
    if (value instanceof Response) return value;
    if (value instanceof Error) throw value;
    if (value instanceof Buffer) return new Response(new Uint8Array(value));
    return value === undefined ? new Response(null, { status: 404 }) : Response.json(value);
  };
}

function client(routes: Map<string, unknown>): EvidenceGitHub {
  return new EvidenceGitHub(
    { consumer: 'test-consumer-token', provider: 'test-provider-token' },
    fetcher(routes),
    now,
  );
}
const databaseArtifacts = `/repos/${consumerRepository}/actions/runs/21/artifacts?per_page=100`;

test('release gate authenticates both artifact archives, canonical workflows, provider deployment and current master', async (): Promise<void> => {
  await verifyRequest(env, request, client(apiFixture()));
});

test('missing/network/TLS metadata, moved master and insufficient authority never pass readiness', async (): Promise<void> => {
  for (const [path, value] of [
    [`/repos/${consumerRepository}/git/ref/heads/master`, { object: { sha: 'f'.repeat(40) } }],
    [
      `/repos/${providerRepository}/collaborators/test-owner/permission`,
      { permission: 'read', user: { id: 9 } },
    ],
    [`/repos/${consumerRepository}/environments/hosted-development`, undefined],
    [`/repos/${providerRepository}/actions/runs/22`, new Error('TLS failure')],
    [`/repos/${providerRepository}/actions/runs/24`, undefined],
    [
      `/repos/${consumerRepository}/actions/workflows/hosted-database.yml/runs?branch=master&event=workflow_dispatch&per_page=1`,
      { total_count: 2, workflow_runs: [{ id: 25 }] },
    ],
    [
      `/repos/${providerRepository}/actions/workflows/hosted-enrollment.yml/runs?branch=main&event=workflow_dispatch&per_page=1`,
      { total_count: 2, workflow_runs: [{ id: 25 }] },
    ],
    [
      `/repos/${providerRepository}/actions/workflows/hosted-preparation.yml/runs?branch=main&event=workflow_dispatch&per_page=1`,
      { total_count: 2, workflow_runs: [{ id: 25 }] },
    ],
  ] as const) {
    const routes = apiFixture();
    routes.set(path, value);
    await assert.rejects(verifyRequest(env, request, client(routes)));
  }
  const routes = apiFixture();
  const deploymentPath = `/repos/${providerRepository}/actions/runs/24`;
  routes.set(deploymentPath, { ...object(routes.get(deploymentPath)), run_attempt: 2 });
  await assert.rejects(verifyRequest(env, request, client(routes)));
});

test('expired, ambiguous, wrong-run or digest-mismatched artifact metadata is rejected', async (): Promise<void> => {
  for (const override of [
    { name: 'mutable-manifest' },
    { expired: true },
    { digest: undefined },
    { digest: `sha256:${'f'.repeat(64)}` },
    {
      workflow_run: {
        id: 999,
        head_sha: env.GITHUB_SHA,
        head_branch: 'master',
        repository_id: 17,
        head_repository_id: 17,
      },
    },
    { expires_at: new Date(now - 1).toISOString() },
    { created_at: new Date(now + 1).toISOString() },
  ]) {
    const routes = apiFixture();
    const listing = object(routes.get(databaseArtifacts));
    const artifacts = listing.artifacts as Record<string, unknown>[];
    routes.set(databaseArtifacts, {
      total_count: 1,
      artifacts: [{ ...artifacts[0], ...override }],
    });
    await assert.rejects(client(routes).report(database, 'master', 'hosted-database-evidence'));
  }
  for (const count of [0, 2, 101]) {
    const routes = apiFixture();
    routes.set(databaseArtifacts, { total_count: count, artifacts: [] });
    await assert.rejects(client(routes).report(database, 'master', 'hosted-database-evidence'));
  }
});

test('archive handling rejects extra/traversal files, malformed JSON, bombs and corrupt CRC without extraction', (): void => {
  assert.deepStrictEqual(artifactJson(zip([['evidence.json', '{"version":1}']])), { version: 1 });
  for (const archive of [
    zip([
      ['evidence.json', '{}'],
      ['extra.json', '{}'],
    ]),
    zip([['../evidence.json', '{}']]),
    zip([['evidence.json', '{']]),
    zip([['evidence.json', '{"kind":"database","kind":"provider"}']]),
    zip([['evidence.json', JSON.stringify('a'.repeat(16384))]]),
    Buffer.alloc(65537),
    Buffer.from('not a zip'),
  ])
    assert.throws(() => artifactJson(archive));
  const corrupt = zip([['evidence.json', '{"version":1}']]);
  corrupt[corrupt.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02])) + 16] ^= 0xff;
  assert.throws(() => artifactJson(corrupt));
});

test('a successful validation-only provider workflow cannot stand in for its actual approved deployment', async (): Promise<void> => {
  const path = `/repos/${providerRepository}/actions/runs/24/attempts/1/jobs?per_page=100`;
  for (const override of [
    { conclusion: 'skipped' },
    { run_attempt: 2 },
    { head_sha: 'f'.repeat(40) },
    { name: 'checks' },
    { steps: [] },
    {
      steps: [
        {
          name: 'Build and deploy the approved release',
          status: 'completed',
          conclusion: 'skipped',
        },
      ],
    },
  ]) {
    const routes = apiFixture();
    const jobs = object(routes.get(path)).jobs as Record<string, unknown>[];
    routes.set(path, { total_count: 1, jobs: [{ ...jobs[0], ...override }] });
    await assert.rejects(verifyRequest(env, request, client(routes)));
  }
});

test('API-issued signed HTTPS artifact download never receives the GitHub bearer and redirects fail closed', async (): Promise<void> => {
  const routes = apiFixture();
  const downloadPath = `/repos/${consumerRepository}/actions/artifacts/501/zip`;
  const archive = routes.get(downloadPath) as Buffer;
  for (const location of [
    'https://signed-storage.example/evidence.zip',
    'http://signed-storage.example/evidence.zip',
  ]) {
    routes.set(downloadPath, new Response(null, { status: 302, headers: { location } }));
    let storageReads = 0;
    const apiFetch = fetcher(routes);
    const downloader: typeof fetch = async (input, options): Promise<Response> => {
      if (String(input).startsWith('https://signed-storage.example/')) {
        storageReads += 1;
        assert.equal(new Headers(options?.headers).get('authorization'), null);
        assert.equal(options?.redirect, 'manual');
        return new Response(new Uint8Array(archive));
      }
      return apiFetch(input, options);
    };
    const github = new EvidenceGitHub(
      { consumer: 'test-consumer-token', provider: 'test-provider-token' },
      downloader,
      now,
    );
    if (location.startsWith('https:')) {
      await github.report(database, 'master', 'hosted-database-evidence');
      assert.equal(storageReads, 1);
    } else {
      await assert.rejects(github.report(database, 'master', 'hosted-database-evidence'));
      assert.equal(storageReads, 0);
    }
  }
});

test('an artifact redirect without a usable Location fails with an evidence error', async (): Promise<void> => {
  const routes = apiFixture();
  const downloadPath = `/repos/${consumerRepository}/actions/artifacts/501/zip`;
  for (const headers of [{}, { location: '/relative/evidence.zip' }]) {
    routes.set(downloadPath, new Response(null, { status: 302, headers }));
    await assert.rejects(client(routes).report(database, 'master', 'hosted-database-evidence'), {
      name: 'Error',
      message: 'Artifact redirect must be an authenticated API-issued HTTPS URL.',
    });
  }
});

test('both scoped GitHub credentials are required without falling back across repository boundaries', (): void => {
  for (const tokens of [
    { consumer: 'test-consumer-token', provider: '' },
    { consumer: '', provider: 'test-provider-token' },
  ])
    assert.throws(() => new EvidenceGitHub(tokens), /scoped GitHub metadata tokens are required/);
});

test('a provider deployment rerun between initial verification and final sweep blocks release', async (): Promise<void> => {
  for (const override of [
    { run_attempt: 2 },
    { run_attempt: 2, status: 'in_progress', conclusion: null },
  ]) {
    const routes = apiFixture();
    const apiFetch = fetcher(routes);
    const path = `/repos/${providerRepository}/actions/runs/24`;
    let reads = 0;
    const racingFetch: typeof fetch = async (input, options): Promise<Response> => {
      if (new URL(String(input)).pathname === path && ++reads === 2)
        routes.set(path, { ...object(routes.get(path)), ...override });
      return apiFetch(input, options);
    };
    const github = new EvidenceGitHub(
      { consumer: 'test-consumer-token', provider: 'test-provider-token' },
      racingFetch,
      now,
    );
    await assert.rejects(verifyRequest(env, request, github), /successful first attempt/);
    assert.equal(reads, 2);
  }
});

test('historical deployment freshness is exempt even after long approvals, but real-clock timestamps remain valid', async (): Promise<void> => {
  const path = `/repos/${providerRepository}/actions/runs/24`;
  const jobsPath = `/repos/${providerRepository}/actions/runs/24/attempts/1/jobs?per_page=100`;
  const routes = apiFixture();
  const deployment = object(routes.get(path));
  routes.set(path, { ...deployment, created_at: new Date(now - 9 * 86400000).toISOString() });
  const jobs = object(routes.get(jobsPath)).jobs as Record<string, unknown>[];
  jobs[0].started_at = new Date(now - 8 * 86400000).toISOString();
  await verifyRequest(env, request, client(routes));
  routes.set(path, { ...object(routes.get(path)), updated_at: new Date(now + 1).toISOString() });
  await assert.rejects(verifyRequest(env, request, client(routes)));
  routes.set(path, { ...deployment, created_at: new Date(now).toISOString() });
  await assert.rejects(verifyRequest(env, request, client(routes)));
});

test('a provider report uploaded by an otherwise successful run cannot fabricate missing isolation results', async (): Promise<void> => {
  const routes = apiFixture();
  const reportPath = `/repos/${providerRepository}/actions/artifacts/501/zip`;
  const report = object(artifactJson(routes.get(reportPath) as Buffer));
  report.isolation = { ownProjectQueries: true, foreignAuthenticationRejected: false };
  const archive = zip([['evidence.json', JSON.stringify(report)]]);
  routes.set(reportPath, archive);
  const listingPath = `/repos/${providerRepository}/actions/runs/22/artifacts?per_page=100`;
  const listing = object(routes.get(listingPath));
  const artifacts = listing.artifacts as Record<string, unknown>[];
  artifacts[0].digest = `sha256:${sha256(archive)}`;
  await assert.rejects(verifyRequest(env, request, client(routes)), /machine-probed isolation/);
});
