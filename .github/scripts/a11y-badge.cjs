// Writes the WCAG checks badge, a Shields.io endpoint file, from the page scans' report, with the
// messages and colors of the "Endpoint badge" section of the accessibility standard in
// wintermuted/corpo. That standard's a11y-badge.mjs reads Playwright Test reports, and these scans
// run in node:test with a11y-report.cjs as a reporter, so this stands in for it.
//
//   node .github/scripts/a11y-badge.cjs --report <file> --out <file> [--outcome <outcome>] [--exit-code]
//
// --outcome is the outcome of the step that ran only the scans: anything but `success` fails the
// badge. --exit-code exits 1 after writing a failing badge. A missing or unreadable report, or one
// with no tests, writes `failing · no scans ran`.
const fs = require('node:fs/promises');
const path = require('node:path');
const { parseArgs } = require('node:util');

const PASSING = '1a7f37';
const FAILING = 'cf222e';

function count(tests) {
  return `${tests} ${tests === 1 ? 'test' : 'tests'}`;
}

function badgeFor(report, outcome = 'success') {
  const ran = (Array.isArray(report?.tests) ? report.tests : []).filter(
    (test) => test.status !== 'skipped',
  );
  const failed = ran.filter((test) => test.status !== 'passed').length;
  let message = `passing · ${count(ran.length)}`;
  if (ran.length === 0) message = 'failing · no scans ran';
  else if (failed > 0) message = `failing · ${failed} of ${count(ran.length)}`;
  else if (outcome !== 'success') message = 'failing · run error';
  return {
    schemaVersion: 1,
    label: 'WCAG 2.2 AA checks',
    message,
    color: message.startsWith('passing') ? PASSING : FAILING,
  };
}

async function readReport(file) {
  try {
    return JSON.parse(await fs.readFile(file, 'utf8'));
  } catch {
    return undefined;
  }
}

async function main() {
  const { values } = parseArgs({
    options: {
      report: { type: 'string' },
      out: { type: 'string' },
      outcome: { type: 'string', default: 'success' },
      'exit-code': { type: 'boolean', default: false },
    },
  });
  if (!values.report || !values.out) {
    throw new Error('Usage: a11y-badge.cjs --report <file> --out <file> [--outcome <outcome>]');
  }
  const badge = badgeFor(await readReport(values.report), values.outcome);
  await fs.mkdir(path.dirname(path.resolve(values.out)), { recursive: true });
  await fs.writeFile(values.out, `${JSON.stringify(badge, null, 2)}\n`);
  console.log(`${badge.label}: ${badge.message}`);
  if (values['exit-code'] && badge.color === FAILING) process.exitCode = 1;
}

if (require.main === module) {
  main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
module.exports = { badgeFor };
