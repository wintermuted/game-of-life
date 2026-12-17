// Deterministic graders for structured final-answer fields such as `VERDICT: reject`.
// Labeled positives and negatives live in grading.test.mjs; recalibrate there before
// changing a grader.

const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function readField(answer, field) {
  const line = new RegExp(
    `^[\\s>*_\`-]*${escape(field)}[*_\`]*\\s*:[*_\`]*[ \\t]*(.*?)[ \\t]*$`,
    'gim',
  );
  const values = [...answer.matchAll(line)].map((match) => match[1]);
  return values.length ? values[values.length - 1] : undefined;
}

export function normalizeValue(value) {
  return value
    .trim()
    .replace(/^[*_`'"]+|[*_`'"]+$/g, '')
    .replace(/[.,;]+$/, '')
    .replace(/[*_`'"]+$/g, '')
    .trim();
}

const normalizePath = (value) =>
  normalizeValue(value).replaceAll('\\', '/').replace(/^\.\//, '').toLowerCase();

export function isFocusedTestCommand(raw, pkg) {
  const command = normalizeValue(raw)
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

export function checkField(check, answer) {
  const kinds = ['oneOf', 'matches', 'testCommand'].filter((kind) => kind in check);
  if (
    typeof check.field !== 'string' ||
    !/^[A-Z][A-Z-]*$/.test(check.field) ||
    kinds.length !== 1
  ) {
    throw new Error(`Expected one field grader for check ${check.id}`);
  }
  if (check.oneOf && (!Array.isArray(check.oneOf) || !check.oneOf.length)) {
    throw new Error(`Expected accepted values for check ${check.id}`);
  }
  const pattern = check.matches === undefined ? undefined : new RegExp(check.matches, 'i');
  const value = readField(answer, check.field);
  if (value === undefined || !normalizeValue(value)) return false;
  if (check.oneOf) return check.oneOf.map(normalizePath).includes(normalizePath(value));
  if (pattern) return pattern.test(normalizePath(value));
  return isFocusedTestCommand(value, check.testCommand);
}

// Two-sided exact binomial (sign) test on discordant pairs, p = 0.5.
export function exactSignTest(wins, losses) {
  const n = wins + losses;
  if (!n) return 1;
  const k = Math.min(wins, losses);
  let tail = 0;
  let coefficient = 1;
  for (let i = 0; i <= k; i++) {
    tail += coefficient;
    coefficient = (coefficient * (n - i)) / (i + 1);
  }
  return Math.min(1, (2 * tail) / 2 ** n);
}
