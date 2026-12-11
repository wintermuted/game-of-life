import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, rmdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { env, event } from './fixtures.js';

test('legacy readiness booleans cannot bypass authenticated evidence in either real release entry point', (): void => {
  const directory = mkdtempSync(join(tmpdir(), 'life-evidence-entry-'));
  const eventPath = join(directory, 'event.json');
  writeFileSync(eventPath, JSON.stringify(event));
  try {
    for (const script of ['prepare-hosted.ts', 'deploy-hosted.ts']) {
      const result = spawnSync(
        process.execPath,
        ['--import', 'tsx', fileURLToPath(new URL(`../${script}`, import.meta.url))],
        {
          env: {
            ...process.env,
            ...env,
            RUNNER_TEMP: directory,
            GITHUB_EVENT_PATH: eventPath,
            GH_TOKEN: '',
            PROVIDER_EVIDENCE_READ_TOKEN: '',
            GITHUB_TOKEN: '',
            MIGRATION_VERIFIED: 'true',
            REQUESTED_APPROVAL_REFERENCE: env.HOSTED_APPROVAL_REFERENCE,
            CLOUDFLARE_API_TOKEN: 'test-never-deploy',
            HOSTED_RUNTIME_SECRETS: '{"legacy":"does-not-authorize"}',
          },
          encoding: 'utf8',
        },
      );
      assert.notEqual(result.status, 0);
      assert.match(result.stderr, /scoped GitHub metadata tokens are required/);
      assert.ok(!existsSync(join(directory, 'life-runtime-secrets.json')));
    }
  } finally {
    rmSync(eventPath);
    rmdirSync(directory);
  }
});

test('release workflow retains environment protection and scopes credentials outside installs and anonymous checks', (): void => {
  const workflow = readFileSync(
    new URL('../../../../.github/workflows/server-identity.yml', import.meta.url),
    'utf8',
  );
  const release = workflow.slice(workflow.indexOf('  deploy-hosted:'));
  assert.match(release, /environment: hosted-development/);
  assert.match(release, /actions: read/);
  assert.match(release, /cancel-in-progress: false/);
  assert.match(release, /ref: \$\{\{ github.sha \}\}/);
  assert.match(release, /persist-credentials: false/);
  assert.doesNotMatch(workflow, /migration_isolation_enrollment_verified|MIGRATION_VERIFIED/);
  assert.equal((release.match(/secrets\.HOSTED_RUNTIME_SECRETS/g) ?? []).length, 1);
  assert.equal((release.match(/secrets\.CLOUDFLARE_API_TOKEN/g) ?? []).length, 1);
  assert.equal((release.match(/secrets\.PROVIDER_EVIDENCE_READ_TOKEN/g) ?? []).length, 2);
  assert.doesNotMatch(release, /secrets\.(?:IDENTITY|NEON|AWS|HOSTED_DATABASE)/);
  const preparation = readFileSync(new URL('../prepare-hosted.ts', import.meta.url), 'utf8');
  const deployment = readFileSync(new URL('../deploy-hosted.ts', import.meta.url), 'utf8');
  assert.ok(preparation.indexOf('await verify(env)') < preparation.indexOf('await writeFile'));
  assert.ok(
    deployment.indexOf('await verifyReleaseEvidence()') <
      deployment.indexOf('const result = spawnSync'),
  );
});
