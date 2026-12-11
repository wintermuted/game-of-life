const assert = require('node:assert/strict');
const { readFileSync, readdirSync } = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { parse } = require('yaml');

test('local reusable workflows fit caller token permissions, including skipped jobs', () => {
  const directory = path.resolve(__dirname, '..', 'workflows');
  const levels = { none: 0, read: 1, write: 2 };
  for (const filename of readdirSync(directory).filter((name) => /\.ya?ml$/.test(name))) {
    const workflow = parse(readFileSync(path.join(directory, filename), 'utf8'));
    for (const [callerName, caller] of Object.entries(workflow.jobs)) {
      const prefix = './.github/workflows/';
      if (!caller.uses?.startsWith(prefix)) continue;
      const available = caller.permissions ?? workflow.permissions ?? {};
      const callee = parse(
        readFileSync(path.join(directory, caller.uses.slice(prefix.length)), 'utf8'),
      );
      for (const [jobName, job] of Object.entries(callee.jobs)) {
        const requested = job.permissions ?? callee.permissions ?? {};
        for (const [scope, permission] of Object.entries(requested)) {
          assert.ok(
            levels[permission] <= (levels[available[scope]] ?? 0),
            `${filename}/${callerName} does not grant ${scope}: ${permission} requested by ${caller.uses}/${jobName}`,
          );
        }
      }
    }
  }
});
