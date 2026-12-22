import assert from 'node:assert/strict';
import { test } from 'node:test';
import { focusedTestCommand } from './graders.mjs';

// Labels for core commands were established by running each command from the repository root
// (exit status and the Vitest files it ran), not by inspection.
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
    '$ npx nx run @game-of-life/core:test',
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

test('focusedTestCommand matches the execution-labelled commands', () => {
  for (const command of CORE_COMMANDS.runsOnlyCoreOnce) {
    assert.equal(focusedTestCommand(command, '@game-of-life/core'), true, command);
  }
  for (const command of CORE_COMMANDS.failsOrIsNotFocused) {
    assert.equal(focusedTestCommand(command, '@game-of-life/core'), false, command);
  }
  assert.equal(
    focusedTestCommand('npx nx run @game-of-life/util:test', '@game-of-life/util'),
    true,
  );
  assert.equal(focusedTestCommand('npm test -w packages\\util', '@game-of-life/util'), true);
  assert.equal(
    focusedTestCommand('npx nx run @game-of-life/core:test', '@game-of-life/util'),
    false,
  );
});
