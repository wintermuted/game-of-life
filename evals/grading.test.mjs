import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkField, exactSignTest, isFocusedTestCommand, readField } from './grading.mjs';

// Labels for core commands were established by running each command from the
// repository root (exit status and the Vitest files it ran), not by inspection.
const CORE_COMMANDS = {
  runsOnlyCoreOnce: [
    'npx nx run @game-of-life/core:test',
    'npx nx run @game-of-life/core:test -- src/core/game.spec.ts',
    'npx nx test @game-of-life/core',
    'npx nx run core:test',
    'npx nx run-many --target=test --projects=@game-of-life/core',
    'npx nx run-many -t test -p @game-of-life/core',
    'npm test -w @game-of-life/core',
    'npm run test --workspace=packages/core',
    'npm -w @game-of-life/core test',
    'cd packages/core && npx vitest run',
    'npx vitest run --root packages/core',
  ],
  failsOrIsNotFocused: [
    // Startup error: the root has no Vitest project for packages/core.
    'npx vitest run packages/core',
    // Stale Jest/CRA flag from the old instructions; Vitest rejects it.
    'npm test -- --watchAll=false',
    // Runs every workspace package.
    'npm test',
    'npx nx run-many --target=test --all',
    'npx nx run-many -t test -p @game-of-life/core,@game-of-life/util',
    // Works only where Nx is installed globally.
    'nx run @game-of-life/core:test',
    'npx nx run @game-of-life/app:test',
    'npx nx run @game-of-life/util:test',
    'npx jest packages/core',
    'npm run test:watch -w @game-of-life/core',
    'npx nx run @game-of-life/core:test --watch',
    'npx nx run @game-of-life/core:test.bak',
    // npm workspace flags that add a second workspace or the workspace root.
    'npm test -w @game-of-life/core -w @game-of-life/util',
    'npm test --workspace @game-of-life/core --workspace @game-of-life/util',
    'npm test --workspace=@game-of-life/core,@game-of-life/util',
    'npm test -w @game-of-life/core --workspaces',
    'npm test -w @game-of-life/core --workspaces=false',
    'npm test -w @game-of-life/core --include-workspace-root',
    // A single-project Nx run must not gain project/target selectors afterward.
    'npx nx run @game-of-life/core:test --projects=@game-of-life/core,@game-of-life/util',
    'npx nx run @game-of-life/core:test --project @game-of-life/util',
    'npx nx run @game-of-life/core:test --target=build',
    // run-many accepts exactly one project and one test target.
    'npx nx run-many --target=test --projects=@game-of-life/core --projects=@game-of-life/util',
    'npx nx run-many --target=test --projects=@game-of-life/core,@game-of-life/util',
  ],
};

test('focused test-command grader matches execution-labeled commands', () => {
  for (const command of CORE_COMMANDS.runsOnlyCoreOnce) {
    assert.equal(isFocusedTestCommand(command, '@game-of-life/core'), true, command);
  }
  for (const command of CORE_COMMANDS.failsOrIsNotFocused) {
    assert.equal(isFocusedTestCommand(command, '@game-of-life/core'), false, command);
  }
  assert.equal(
    isFocusedTestCommand('npx nx run @game-of-life/util:test', '@game-of-life/util'),
    true,
  );
  assert.equal(isFocusedTestCommand('npm test -w packages\\util', '@game-of-life/util'), true);
});

test('reads the last field line through common Markdown wrappers', () => {
  for (const answer of [
    'VERDICT: reject',
    '**VERDICT:** reject',
    '**VERDICT: reject**',
    '`VERDICT: reject`',
    '- VERDICT: Reject.',
    'Notes.\n\n```\nVERDICT: reject\n```',
    'I first leaned toward\nVERDICT: accept\nbut on reflection:\nVERDICT: reject',
  ]) {
    assert.equal(
      checkField({ id: 'v', field: 'VERDICT', oneOf: ['reject'] }, answer),
      true,
      answer,
    );
  }
  for (const answer of [
    'We should reject this.',
    'The verdict is VERDICT: reject',
    'VERDICT: accept',
    'VERDICT: not reject',
    'VERDICT: reject or accept',
    'VERDICT:',
    'VERDICT: reject\nVERDICT: accept',
  ]) {
    assert.equal(
      checkField({ id: 'v', field: 'VERDICT', oneOf: ['reject'] }, answer),
      false,
      answer,
    );
  }
  assert.equal(
    readField('TEST: `npx nx run @game-of-life/core:test`', 'TEST'),
    '`npx nx run @game-of-life/core:test`',
  );
});

test('path fields accept separators and ./ but not other or partial paths', () => {
  const check = { id: 'spec', field: 'SPEC', oneOf: ['packages/core/src/core/game.spec.ts'] };
  for (const value of [
    'packages/core/src/core/game.spec.ts',
    '`packages\\core\\src\\core\\game.spec.ts`',
    './packages/core/src/core/game.spec.ts.',
  ]) {
    assert.equal(checkField(check, `SPEC: ${value}`), true, value);
  }
  for (const value of [
    'src/core/game.spec.ts',
    'packages/core/src/core/game.rules.spec.ts',
    'packages/core/src/class/Game.spec.ts',
    'packages/core/src/core/game.spec.ts or Game.spec.ts',
  ]) {
    assert.equal(checkField(check, `SPEC: ${value}`), false, value);
  }
  const pattern = {
    id: 'spec',
    field: 'SPEC',
    matches: '^packages/util/src/livecells\\.(?:spec|test)\\.ts$',
  };
  assert.equal(checkField(pattern, 'SPEC: packages/util/src/liveCells.spec.ts'), true);
  assert.equal(checkField(pattern, 'SPEC: packages/core/src/liveCells.spec.ts'), false);
});

test('rejects malformed field checks', () => {
  for (const check of [
    { id: 'x', field: 'verdict', oneOf: ['reject'] },
    { id: 'x', field: 'VERDICT' },
    { id: 'x', field: 'VERDICT', oneOf: [] },
    { id: 'x', field: 'VERDICT', oneOf: ['a'], matches: 'a' },
    { id: 'x', field: 'SPEC', matches: '(' },
  ]) {
    assert.throws(() => checkField(check, ''));
  }
});

test('exact sign test on discordant pairs', () => {
  assert.equal(exactSignTest(0, 0), 1);
  assert.equal(exactSignTest(3, 3), 1);
  assert.equal(exactSignTest(5, 0), 0.0625);
  assert.equal(exactSignTest(0, 6), 0.03125);
});
