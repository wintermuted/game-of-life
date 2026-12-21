const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { parse } = require('yaml');

test('the CI gate waits for every other job in run-tests.yml', () => {
  const workflow = parse(
    readFileSync(path.resolve(__dirname, '..', 'workflows', 'run-tests.yml'), 'utf8'),
  );
  const gated = new Set(workflow.jobs.ci.needs);
  const missing = Object.keys(workflow.jobs).filter((job) => job !== 'ci' && !gated.has(job));
  assert.deepEqual(missing, []);
});
