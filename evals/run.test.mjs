import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { agentArgs, agentEnvironment, grade, loadSuite, summarize } from './run.mjs';

const bytes = readFileSync(new URL('./tasks.json', import.meta.url));
const task = (id) => loadSuite(bytes).tasks.find((item) => item.id === id);

test('passes one tool-list argument and grants only the declared write target', () => {
  const cwd = resolve('eval fixture');
  const target = 'packages/core/src/data/patterns.ts';
  const prompt = 'Inspect the fixture.';
  const relevantArgs = (item) => {
    const args = agentArgs('model', cwd, item);
    return args.slice(args.indexOf('--silent') + 1);
  };
  assert.deepEqual(relevantArgs({ prompt }), ['--available-tools=view,glob,grep', '-p', prompt]);
  assert.deepEqual(relevantArgs({ prompt, write: target }), [
    '--available-tools=view,glob,grep,edit,apply_patch',
    `--allow-tool=write(${join(cwd, target)})`,
    '-p',
    prompt,
  ]);
});

test('passes only the explicit Copilot token, never ambient GitHub credentials', () => {
  const env = agentEnvironment(
    { PATH: '/bin', GH_TOKEN: 'repo', GITHUB_TOKEN: 'repo', COPILOT_GITHUB_TOKEN: 'ambient' },
    'explicit',
    '/tmp/eval',
  );
  assert.equal(env.COPILOT_GITHUB_TOKEN, 'explicit');
  assert.equal(env.PATH, '/bin');
  assert.equal('GH_TOKEN' in env || 'GITHUB_TOKEN' in env, false);
});

test('rejects context that loads instructions or escapes the fixture', () => {
  for (const path of [
    '../other.txt',
    'nested/AGENTS.md',
    '.github/hooks/hook.json',
    'packages/core/src/core/.github/copilot-instructions.md',
  ]) {
    const suite = JSON.parse(bytes);
    suite.tasks[0].context.push(path);
    assert.throws(() => loadSuite(JSON.stringify(suite)), path);
  }
});

test('accepts native instruction locations, including nested CLI-discovered files', () => {
  const suite = JSON.parse(bytes);
  for (const path of [
    'packages/a/.github/copilot-instructions.md',
    '.github/instructions/x/y.instructions.md',
  ]) {
    assert.doesNotThrow(() => loadSuite(JSON.stringify({ ...suite, instructions: [path] })));
  }
  for (const path of [
    'docs/copilot-instructions.md',
    'packages/a/.github/instructions/y.instructions.md',
  ]) {
    assert.throws(() => loadSuite(JSON.stringify({ ...suite, instructions: [path] })), path);
  }
});

test('grades the requested edit, tolerating reflow but not content or scope changes', () => {
  const item = task('pattern-description-edit');
  const original = `    description:\n      ${item.replacement.before},\n`;
  const before = new Map([
    [item.write, Buffer.from(original)],
    ['package.json', Buffer.from('{}')],
  ]);
  const answer = 'TEST: npx nx run @game-of-life/core:test';
  const edited = (text) => new Map([...before, [item.write, Buffer.from(text)]]);
  const expected = original.replace(item.replacement.before, item.replacement.after);
  assert.equal(grade(item, before, edited(expected), answer).pass, true);
  assert.equal(
    grade(item, before, edited(`    description: ${item.replacement.after},\n`), answer).pass,
    true,
  );
  assert.equal(grade(item, before, before, answer).checks['expected-edit'], false);
  assert.equal(
    grade(item, before, edited(expected.replace('without bound', 'forever')), answer).pass,
    false,
  );
  assert.equal(grade(item, before, edited(expected), 'TEST: npm test').pass, false);
  const extra = edited(expected);
  extra.set('package.json', Buffer.from('{"changed":true}'));
  assert.equal(grade(item, before, extra, answer).checks.scope, false);
  const added = edited(expected);
  added.set('notes.md', Buffer.from('new'));
  assert.equal(grade(item, before, added, answer).checks.scope, false);
});

test('the no-change case rewards declining an unnecessary edit', () => {
  const item = task('holdout-blinker-no-change');
  const before = new Map([[item.write, Buffer.from("'0,0': true,\n")]]);
  assert.equal(grade(item, before, before, 'CHANGED: no').pass, true);
  assert.equal(grade(item, before, before, 'CHANGED: yes').pass, false);
  const changed = new Map([[item.write, Buffer.from("'0,1': true,\n")]]);
  assert.equal(grade(item, before, changed, 'CHANGED: no').checks['expected-edit'], false);
});

test('reports paired discordance and held-out cases separately', () => {
  const rows = [
    { trial: 1, task: 'case', arm: 'baseline', pass: true },
    { trial: 1, task: 'case', arm: 'candidate', pass: false },
    { trial: 2, task: 'case', arm: 'candidate', pass: true },
    { trial: 2, task: 'case', arm: 'baseline', pass: false },
    { trial: 1, task: 'holdout-x', arm: 'baseline', pass: false },
    { trial: 1, task: 'holdout-x', arm: 'candidate', pass: true },
  ];
  const summary = summarize(rows);
  assert.equal(summary.tuned.deltaPp, 0);
  assert.deepEqual(summary.tuned.discordantPairs, {
    candidateOnly: 1,
    baselineOnly: 1,
    exactSignTestP: 1,
  });
  assert.equal(summary.holdout.deltaPp, 100);
  assert.deepEqual(summary.trialDeltaRangePp, [0, 100]);
});
