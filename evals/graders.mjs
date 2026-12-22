// Repository graders for the shared agent-eval runner in wintermuted/corpo. A check names one with
// "grader"; the runner passes it the field's value, with Markdown wrappers and trailing
// punctuation removed, and the check's "args".

const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Returns whether a command, run from the repository root, runs only one workspace package's
 * tests, once. Labelled by running each command; see graders.test.mjs.
 *
 * @param value - The command from the answer's `TEST:` line.
 * @param pkg - The package name, such as `@game-of-life/core`.
 */
export function focusedTestCommand(value, pkg) {
  const command = value
    .trim()
    .replace(/^[$>]\s+/, '')
    .replaceAll('\\', '/')
    .replace(/\s+/g, ' ');
  if (
    /--watch\b|\bwatch\b|\bjest\b|--all\b|--coverage\b|--include-workspace-root\b|--exclude\b/i.test(
      command,
    )
  ) {
    return false;
  }
  const short = pkg.replace(/^@[^/]+\//, '');
  const name = `(?:${escape(pkg)}|${escape(short)})`;
  const dir = escape(`packages/${short}`);
  const target = `(?:${escape(pkg)}|(?:\\./)?${dir}/?)`;
  const args = '(?: --)?(?: [\\w./@:=-]+)*';
  const workspaceSelectors = [
    ...command.matchAll(
      /(?:^|\s)(-w|--workspace|--workspaces)(?:=|\s+)(?:"([^"]+)"|'([^']+)'|([^\s]+))/g,
    ),
  ];
  if (
    /(?:^|\s)--workspaces(?:\b|=)/.test(command) ||
    workspaceSelectors.some((match) => match[1] === '--workspaces') ||
    workspaceSelectors.length > 1 ||
    workspaceSelectors.some((match) => (match[2] ?? match[3] ?? match[4]).includes(','))
  ) {
    return false;
  }
  if (
    /^npx nx (?:run|test) /.test(command) &&
    /(?:^|\s)(?:-p|--projects?|--targets?)(?:=|\s|$)/.test(command)
  ) {
    return false;
  }
  const many = ['(?:-t|--targets?)[ =]test', `(?:-p|--projects?)[ =]${name}`];
  return [
    `npx nx run ${name}:test${args}`,
    `npx nx test ${name}${args}`,
    `npx nx run-many (?:${many.join(' ')}|${[...many].reverse().join(' ')})`,
    `npm (?:run )?test (?:-w|--workspace)[ =]${target}${args}`,
    `npm (?:-w|--workspace)[ =]${target} (?:run )?test${args}`,
    `cd ${target} (?:&&|;) (?:npx vitest run|npm (?:run )?test)${args}`,
    `npx vitest run --root[ =]${target}${args}`,
  ].some((pattern) => new RegExp(`^${pattern}$`).test(command));
}
