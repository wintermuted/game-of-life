// A node:test reporter that writes each page scan's result as JSON for a11y-badge.cjs:
//   node --test --test-reporter=./a11y-report.cjs --test-reporter-destination=a11y-report.json
// Tests count; suites pass their tests' results up, and subtests pass or fail with their test.
// A suite that fails without reporting a test, for example because a hook failed, and a file
// that fails before any test each count as one failed test.

function status(type, data) {
  if (data.skip !== undefined && data.skip !== false) return 'skipped';
  if (data.todo !== undefined && data.todo !== false) return 'skipped';
  return type === 'test:pass' ? 'passed' : 'failed';
}

module.exports = async function* a11yReport(source) {
  const tests = [];
  // A parent reports after its children, so each level keeps its results until its parent says
  // whether it's a suite, which passes them up, or a test, which stands for them.
  const pending = new Map();
  for await (const { type, data } of source) {
    if (type !== 'test:pass' && type !== 'test:fail') continue;
    const level = (nesting) => `${data.file}\n${nesting}`;
    const children = pending.get(level(data.nesting + 1)) ?? [];
    pending.delete(level(data.nesting + 1));
    const suite = data.details?.type === 'suite';
    const results =
      suite && (children.length > 0 || type === 'test:pass')
        ? children
        : [{ name: data.name, file: data.file, status: status(type, data) }];
    if (data.nesting === 0) tests.push(...results);
    else
      pending.set(level(data.nesting), [...(pending.get(level(data.nesting)) ?? []), ...results]);
  }
  yield `${JSON.stringify({ tests }, null, 2)}\n`;
};
