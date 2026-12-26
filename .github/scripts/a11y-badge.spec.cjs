const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { pathToFileURL } = require('node:url');
const { describe, test } = require('node:test');
const { badgeFor } = require('./a11y-badge.cjs');

// A URL, because node:test can't load a reporter from an absolute Windows path.
const reporter = pathToFileURL(path.join(__dirname, 'a11y-report.cjs')).href;
const badgeScript = path.join(__dirname, 'a11y-badge.cjs');

async function directory(t) {
  const created = await fs.mkdtemp(path.join(os.tmpdir(), 'life-a11y-badge-'));
  t.after(() => fs.rm(created, { recursive: true, force: true }));
  return created;
}

// Runs node:test on the files with the reporter, and returns the report it writes. The run is a
// fresh one, not a child of the test running it, so NODE_TEST_CONTEXT is dropped.
async function report(cwd, files) {
  for (const [name, source] of Object.entries(files)) {
    await fs.writeFile(path.join(cwd, name), source);
  }
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  spawnSync(
    process.execPath,
    [
      '--test',
      `--test-reporter=${reporter}`,
      '--test-reporter-destination=report.json',
      ...Object.keys(files),
    ],
    { cwd, encoding: 'utf8', env },
  );
  return JSON.parse(await fs.readFile(path.join(cwd, 'report.json'), 'utf8'));
}

function badge(cwd, ...args) {
  const out = path.join(cwd, 'badges', 'accessibility.json');
  const result = spawnSync(process.execPath, [badgeScript, '--out', out, ...args], {
    cwd,
    encoding: 'utf8',
  });
  return { status: result.status, stderr: result.stderr, read: () => fs.readFile(out, 'utf8') };
}

describe('WCAG checks badge', () => {
  test('gives the standard messages and colors', () => {
    const tests = (...statuses) => ({ tests: statuses.map((status) => ({ status })) });
    const expect = (report, outcome, message, color) =>
      assert.deepEqual(badgeFor(report, outcome), {
        schemaVersion: 1,
        label: 'WCAG 2.2 AA checks',
        message,
        color,
      });
    expect(tests('passed', 'passed', 'skipped'), 'success', 'passing · 2 tests', '1a7f37');
    expect(tests('passed'), 'success', 'passing · 1 test', '1a7f37');
    expect(tests('passed', 'failed', 'failed'), 'failure', 'failing · 2 of 3 tests', 'cf222e');
    expect(tests('passed', 'passed'), 'failure', 'failing · run error', 'cf222e');
    expect(tests('skipped'), 'success', 'failing · no scans ran', 'cf222e');
    expect(undefined, 'success', 'failing · no scans ran', 'cf222e');
  });

  test('counts the tests node:test ran, not their suites, subtests or skipped tests', async (t) => {
    const cwd = await directory(t);
    const { tests } = await report(cwd, {
      'pages.test.cjs': `
        const { describe, test } = require('node:test');
        describe('pages', () => {
          test('home', () => {});
          test('about', () => { throw new Error('violation'); });
          test('later', { skip: true }, () => {});
          describe('dialogs', () => {
            test('shortcuts', async (t) => { await t.test('opens', () => {}); });
          });
        });
        test('outside a suite', () => {});
      `,
      'hook.test.cjs': `
        const { before, describe, test } = require('node:test');
        describe('needs a server', () => {
          before(() => { throw new Error('no server'); });
          test('scan', () => {});
        });
      `,
      'broken.test.cjs': 'throw new Error("does not load");',
    });
    const byStatus = (wanted) =>
      tests
        .filter(({ status }) => status === wanted)
        .map(({ name }) => name)
        .sort();
    assert.deepEqual(byStatus('passed'), ['home', 'outside a suite', 'shortcuts']);
    assert.deepEqual(byStatus('skipped'), ['later']);
    assert.equal(tests.filter(({ status }) => status === 'failed').length, 3);
    assert.ok(byStatus('failed').includes('about'));
  });

  test('writes the badge file and fails the step only with --exit-code', async (t) => {
    const cwd = await directory(t);
    await fs.writeFile(
      path.join(cwd, 'report.json'),
      JSON.stringify({ tests: [{ status: 'passed' }, { status: 'failed' }] }),
    );
    const failing = badge(cwd, '--report', 'report.json', '--exit-code');
    assert.equal(failing.status, 1, failing.stderr);
    assert.equal(JSON.parse(await failing.read()).message, 'failing · 1 of 2 tests');
    assert.equal(badge(cwd, '--report', 'report.json').status, 0);

    const missing = badge(cwd, '--report', 'no-scans-ran.json', '--outcome', 'success');
    assert.equal(missing.status, 0, missing.stderr);
    assert.deepEqual(JSON.parse(await missing.read()), {
      schemaVersion: 1,
      label: 'WCAG 2.2 AA checks',
      message: 'failing · no scans ran',
      color: 'cf222e',
    });
  });
});
