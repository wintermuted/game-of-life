import { execFile, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual, parseArgs, promisify } from 'node:util';
import { checkField, exactSignTest } from './grading.mjs';

const exec = promisify(execFile);
const root = fileURLToPath(new URL('../', import.meta.url));
const digest = (data) => createHash('sha256').update(data).digest('hex');
const git = (args, cwd = root) => execFileSync('git', args, { cwd, maxBuffer: 16 * 1024 * 1024 });
const INSTRUCTION_PATH =
  /^(?:(?:[\w.-]+\/)*(?:AGENTS\.md|\.github\/copilot-instructions\.md)|\.github\/instructions\/(?:[\w.-]+\/)*[\w.-]+\.instructions\.md)$/;
const AGENT_CONFIG =
  /(^|\/)(?:AGENTS\.md|CLAUDE\.md|GEMINI\.md|\.mcp\.json|\.github\/|\.claude\/)/i;

function trackedPath(path) {
  if (
    typeof path !== 'string' ||
    !path
      .split('/')
      .every((part) => /^[\w.-]+$/.test(part) && !['.', '..', '.git'].includes(part.toLowerCase()))
  ) {
    throw new Error(`Not a portable fixture path: ${path}`);
  }
  return path;
}

function readBlob(ref, path, optional = false) {
  const entry = git(['ls-tree', ref, '--', path]).toString().trimEnd();
  if (!entry && optional) return undefined;
  const match = /^100(?:644|755) blob ([a-f0-9]+)\t(.+)$/.exec(entry);
  if (!match || match[2] !== path)
    throw new Error(`Expected a regular tracked file: ${ref}:${path}`);
  return git(['cat-file', 'blob', match[1]]);
}

function validateEdit(task) {
  if (!task.write) {
    if (task.replacement || task.expect) {
      throw new Error(`Edit expectation without a write target: ${task.id}`);
    }
    return;
  }
  if (!task.context.includes(task.write))
    throw new Error(`Write target not in context: ${task.id}`);
  const unchanged = task.expect === 'unchanged' && task.replacement === undefined;
  const replaced =
    task.expect === undefined &&
    typeof task.replacement?.before === 'string' &&
    task.replacement.before !== '' &&
    typeof task.replacement?.after === 'string' &&
    task.replacement.before !== task.replacement.after;
  if (!unchanged && !replaced) {
    throw new Error(`Expected a changed replacement or "expect": "unchanged" for ${task.id}`);
  }
}

export function loadSuite(bytes) {
  const suite = JSON.parse(bytes);
  if (!Array.isArray(suite.instructions) || !Array.isArray(suite.tasks) || !suite.tasks.length) {
    throw new Error('Expected instruction paths and at least one task');
  }
  for (const path of suite.instructions) {
    if (!INSTRUCTION_PATH.test(trackedPath(path))) {
      throw new Error(`Unsupported instruction path: ${path}`);
    }
  }
  const ids = new Set();
  for (const task of suite.tasks) {
    if (!/^[a-z][a-z0-9-]*$/.test(task.id) || ids.has(task.id) || !task.prompt?.trim()) {
      throw new Error(`Missing or duplicate task id/prompt: ${task.id}`);
    }
    ids.add(task.id);
    if (
      !Array.isArray(task.context) ||
      !task.context.length ||
      new Set(task.context).size !== task.context.length
    ) {
      throw new Error(`Expected unique context files for ${task.id}`);
    }
    for (const path of task.context) {
      if (AGENT_CONFIG.test(trackedPath(path))) {
        throw new Error(`Keep agent configuration out of task context: ${path}`);
      }
    }
    validateEdit(task);
    if (
      !Array.isArray(task.checks) ||
      !task.checks.length ||
      new Set(task.checks.map(({ id }) => id)).size !== task.checks.length ||
      task.checks.some(({ id }) => !id || ['scope', 'expected-edit'].includes(id))
    ) {
      throw new Error(`Expected unique field checks for ${task.id}`);
    }
    for (const check of task.checks) checkField(check, '');
  }
  return suite;
}

function snapshot(cwd, path = cwd) {
  return readdirSync(path, { withFileTypes: true }).flatMap((entry) => {
    if (path === cwd && entry.name === '.git') return [];
    const file = join(path, entry.name);
    if (entry.isDirectory()) return snapshot(cwd, file);
    return [
      [
        relative(cwd, file).split(sep).join('/'),
        lstatSync(file).isFile() ? readFileSync(file) : null,
      ],
    ];
  });
}

const collapse = (text) => text.replace(/\s+/g, ' ').trim();

export function grade(task, before, after, answer) {
  const same = (left, right) => left?.equals(right ?? Buffer.alloc(0)) === true && right != null;
  const checks = {
    scope:
      [...after.keys()].every((path) => before.has(path)) &&
      [...before].every(([path, bytes]) =>
        path === task.write ? Buffer.isBuffer(after.get(path)) : same(bytes, after.get(path)),
      ),
  };
  if (task.write) {
    const original = before.get(task.write);
    const actual = after.get(task.write);
    if (task.expect === 'unchanged') {
      checks['expected-edit'] = same(original, actual);
    } else {
      const text = original.toString();
      const { before: oldText, after: newText } = task.replacement;
      if (text.split(oldText).length !== 2) throw new Error(`Stale fixture for ${task.id}`);
      // Whitespace-insensitive, so reflowing the edited statement is not a failure.
      checks['expected-edit'] =
        Buffer.isBuffer(actual) &&
        collapse(actual.toString()) === collapse(text.replace(oldText, () => newText));
    }
  }
  for (const check of task.checks) checks[check.id] = checkField(check, answer);
  return { checks, pass: Object.values(checks).every(Boolean) };
}

export function summarize(rows) {
  const round = (n) => Number(n.toFixed(4));
  const tally = (items) => {
    const passed = items.filter((row) => row.pass).length;
    return { passed, total: items.length, ratePct: round((100 * passed) / items.length) };
  };
  const compare = (items) => {
    const baseline = tally(items.filter((row) => row.arm === 'baseline'));
    const candidate = tally(items.filter((row) => row.arm === 'candidate'));
    const pairs = new Map();
    for (const row of items) {
      const key = `${row.trial}:${row.task}`;
      pairs.set(key, { ...pairs.get(key), [row.arm]: row.pass });
    }
    const values = [...pairs.values()];
    const candidateOnly = values.filter((pair) => pair.candidate && !pair.baseline).length;
    const baselineOnly = values.filter((pair) => pair.baseline && !pair.candidate).length;
    return {
      baseline,
      candidate,
      deltaPp: round(candidate.ratePct - baseline.ratePct),
      discordantPairs: {
        candidateOnly,
        baselineOnly,
        exactSignTestP: round(exactSignTest(candidateOnly, baselineOnly)),
      },
    };
  };
  const select = (field) =>
    [...new Set(rows.map((row) => row[field]))].map((value) => ({
      [field]: value,
      ...compare(rows.filter((row) => row[field] === value)),
    }));
  const byTrial = select('trial');
  const deltas = byTrial.map(({ deltaPp }) => deltaPp);
  const holdout = rows.filter((row) => row.task.startsWith('holdout-'));
  const tuned = rows.filter((row) => !row.task.startsWith('holdout-'));
  return {
    ...compare(rows),
    tuned: tuned.length ? compare(tuned) : null,
    holdout: holdout.length ? compare(holdout) : null,
    byTask: select('task'),
    byTrial,
    trialDeltaRangePp: [Math.min(...deltas), Math.max(...deltas)],
    noise:
      'Descriptive only. The sign test treats paired attempts as independent, but repeated trials of one task are correlated; a small fixed suite cannot establish significance or predict unseen tasks.',
  };
}

export function agentArgs(model, cwd, task) {
  const tools = ['view', 'glob', 'grep', ...(task.write ? ['edit', 'apply_patch'] : [])];
  return [
    '--disable-builtin-mcps',
    '--disable-client-telemetry',
    '--trust-folder',
    '--sync-session=off',
    '--model',
    model,
    '--stream',
    'off',
    '--silent',
    `--available-tools=${tools.join(',')}`,
    ...(task.write ? [`--allow-tool=write(${join(cwd, task.write)})`] : []),
    '-p',
    task.prompt,
  ];
}

export function agentEnvironment(source, token, temp) {
  const env = Object.fromEntries(
    Object.entries(source).filter(([key]) =>
      /^(path|pathext|systemroot|windir|comspec|home|userprofile|localappdata|appdata|tmp|temp|tmpdir|https?_proxy|no_proxy|ssl_cert_file|node_extra_ca_certs)$/i.test(
        key,
      ),
    ),
  );
  env.COPILOT_GITHUB_TOKEN = token;
  env.COPILOT_CACHE_HOME = join(temp, 'cache');
  return env;
}

function parseOptions() {
  const { values: options } = parseArgs({
    options: {
      code: { type: 'string' },
      baseline: { type: 'string' },
      candidate: { type: 'string' },
      model: { type: 'string' },
      trials: { type: 'string', default: '3' },
      output: { type: 'string' },
    },
  });
  const trials = Number(options.trials);
  if (
    !options.code ||
    !options.baseline ||
    !options.candidate ||
    !options.model ||
    options.model === 'auto' ||
    !options.output ||
    !Number.isInteger(trials) ||
    trials < 2
  ) {
    throw new Error(
      'Usage: node evals/run.mjs --code REF --baseline REF --candidate REF --model MODEL --trials N --output FILE (N >= 2)',
    );
  }
  return { ...options, trials };
}

async function main() {
  const options = parseOptions();
  const token = process.env.EVAL_COPILOT_TOKEN;
  if (!token?.trim()) {
    throw new Error('Set EVAL_COPILOT_TOKEN explicitly; ambient authentication is not used.');
  }

  const refs = Object.fromEntries(
    ['code', 'baseline', 'candidate'].map((key) => [
      key,
      git(['rev-parse', '--verify', '--end-of-options', `${options[key]}^{commit}`])
        .toString()
        .trim(),
    ]),
  );
  const bytes = readFileSync(new URL('./tasks.json', import.meta.url));
  const suite = loadSuite(bytes);
  const configs = Object.fromEntries(
    ['baseline', 'candidate'].map((arm) => [
      arm,
      new Map(
        suite.instructions.flatMap((path) => {
          const content = readBlob(refs[arm], path, true);
          return content === undefined ? [] : [[path, content]];
        }),
      ),
    ]),
  );
  if (isDeepStrictEqual(configs.baseline, configs.candidate)) {
    throw new Error('Baseline and candidate have identical configured instruction files.');
  }
  const context = new Map(
    [...new Set(suite.tasks.flatMap((task) => task.context))].map((path) => [
      path,
      readBlob(refs.code, path),
    ]),
  );

  const temp = mkdtempSync(join(tmpdir(), 'agent-eval-'));
  try {
    const agentEnv = agentEnvironment(process.env, token, temp);
    const cliOptions = { env: agentEnv, cwd: temp, windowsHide: true, timeout: 300_000 };
    const { stdout: cliVersion } = await exec('copilot', ['--version'], {
      ...cliOptions,
      env: { ...agentEnv, COPILOT_HOME: join(temp, 'version') },
    });
    const rows = [];
    for (let trial = 1; trial <= options.trials; trial++) {
      for (const [index, task] of suite.tasks.entries()) {
        const arms = (trial + index) % 2 ? ['baseline', 'candidate'] : ['candidate', 'baseline'];
        const pair = await Promise.allSettled(
          arms.map(async (arm) => {
            const label = `${trial}-${task.id}-${arm}`;
            const cwd = join(temp, 'work', label);
            const before = new Map([
              ...task.context.map((path) => [path, context.get(path)]),
              ...configs[arm],
            ]);
            for (const [path, content] of before) {
              const file = join(cwd, path);
              mkdirSync(dirname(file), { recursive: true });
              writeFileSync(file, content);
            }
            git(['init', '--quiet', '--template='], cwd);
            let answer;
            try {
              ({ stdout: answer } = await exec('copilot', agentArgs(options.model, cwd, task), {
                ...cliOptions,
                cwd,
                env: { ...agentEnv, COPILOT_HOME: join(temp, 'home', label) },
              }));
            } catch (error) {
              const detail = error.stderr || error.stdout || error.message;
              throw new Error(
                `${label}: ${String(detail).replaceAll(token, '[redacted]').trim().slice(0, 1000)}`,
              );
            }
            if (!answer.trim()) throw new Error(`${label}: agent returned no answer`);
            const result = grade(task, before, new Map(snapshot(cwd)), answer);
            console.error(`${label}: ${result.pass ? 'pass' : 'fail'}`);
            return { trial, task: task.id, arm, ...result };
          }),
        );
        const errors = pair.filter((result) => result.status === 'rejected');
        if (errors.length) throw new Error(errors.map(({ reason }) => reason.message).join('\n'));
        rows.push(...pair.map(({ value }) => value));
      }
    }
    const report = {
      schema: 1,
      refs,
      model: options.model,
      cli: cliVersion.trim(),
      trials: options.trials,
      suiteSha256: digest(bytes),
      runnerSha256: digest(readFileSync(fileURLToPath(import.meta.url))),
      graderSha256: digest(readFileSync(new URL('./grading.mjs', import.meta.url))),
      summary: summarize(rows),
      rows,
    };
    writeFileSync(resolve(options.output), `${JSON.stringify(report, null, 2)}\n`, { flag: 'wx' });
    console.log(JSON.stringify(report.summary, null, 2));
  } finally {
    rmSync(temp, { recursive: true, maxRetries: 3 });
  }
}

if (resolve(process.argv[1] ?? '') === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
