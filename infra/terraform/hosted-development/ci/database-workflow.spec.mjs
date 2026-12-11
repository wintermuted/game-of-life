import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { parse } from 'yaml';

test('database workflow has no automatic trigger or ambient SQL credentials and serializes with provisioning', () => {
  const workflow = parse(
    readFileSync(
      new URL('../../../../.github/workflows/hosted-database.yml', import.meta.url),
      'utf8',
    ),
  );
  assert.deepStrictEqual(Object.keys(workflow.on), ['workflow_dispatch']);
  assert.equal(workflow.concurrency.group, 'game-of-life-hosted-infrastructure');
  assert.equal(workflow.concurrency['cancel-in-progress'], false);
  assert.equal(workflow.env, undefined);
  assert.equal(workflow.jobs.inventory.environment, 'hosted-infrastructure');
  assert.equal(workflow.jobs.database.environment, 'hosted-database');
  assert.equal(workflow.jobs.database.needs, 'inventory');
  assert.equal(workflow.jobs.database.if, "inputs.operation != 'preflight'");
  const steps = workflow.jobs.database.steps;
  const credentialStep = steps.find((step) => step.env?.HOSTED_DATABASE_ADMIN_PASSWORD);
  assert.ok(
    steps.findIndex((step) => step.run?.startsWith('npm ci')) < steps.indexOf(credentialStep),
  );
  assert.equal(credentialStep.env.AWS_SECRET_ACCESS_KEY, undefined);
  assert.equal(credentialStep.env.NEON_API_KEY, undefined);
  assert.equal(credentialStep.env.HOSTED_RUNTIME_SECRETS, undefined);
  assert.match(credentialStep.env.HOSTED_DATABASE_ADMIN_PASSWORD, /bootstrap.*initialize-login/);
  assert.match(credentialStep.env.HOSTED_DATABASE_MIGRATION_PASSWORD, /initialize-login.*migrate/);
  assert.match(credentialStep.env.HOSTED_DATABASE_RUNTIME_PASSWORD, /initialize-login.*verify/);
  const uploads = Object.values(workflow.jobs).flatMap((job) =>
    job.steps.filter((step) => step.uses?.startsWith('actions/upload-artifact@')),
  );
  assert.equal(uploads.length, 1);
  assert.equal(uploads[0].uses, 'actions/upload-artifact@v4');
  assert.equal(uploads[0].if, "success() && inputs.operation == 'verify'");
  assert.deepStrictEqual(uploads[0].with, {
    name: 'hosted-database-evidence',
    path: '${{ runner.temp }}/hosted-database-evidence/evidence.json',
    'if-no-files-found': 'error',
    'retention-days': 1,
    overwrite: false,
  });
  assert.ok(steps.indexOf(uploads[0]) > steps.indexOf(credentialStep));
  assert.equal(uploads[0].env, undefined);
  for (const job of Object.values(workflow.jobs)) {
    assert.equal(job.env, undefined);
    assert.equal(
      job.steps.some((step) => /wrangler|terraform apply/.test(step.uses ?? step.run ?? '')),
      false,
    );
  }
});
