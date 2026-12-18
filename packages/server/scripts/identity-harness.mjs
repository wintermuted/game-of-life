import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { execFile, execFileSync } from 'node:child_process';
import { promisify } from 'node:util';
import { join } from 'node:path';

export async function identityHarness() {
  const state = process.env.LIFE_STATE;
  const run = JSON.parse(await readFile(join(state, 'run.json'), 'utf8'));
  assert.match(run.project, /^life-identity-[a-f0-9]{12}$/);
  const source = join(state, 'provider');
  const identity = `http://localhost:${run.ports[0]}`;
  const inbox = `http://localhost:${run.ports[1]}`;
  const apps = {
    a: `http://app-a.localhost:${run.ports[2]}`,
    b: `http://app-b.localhost:${run.ports[3]}`,
  };
  const evidence = join(state, 'evidence');
  await mkdir(evidence, { recursive: true });
  function composeArgs(...args) {
    return [
      'compose',
      '--project-directory',
      source,
      '--env-file',
      join(source, '.env'),
      '-p',
      run.project,
      '-f',
      join(source, 'compose.yaml'),
      '-f',
      join(source, 'compose.examples.yaml'),
      '-f',
      join(process.env.BFF_SOURCE, 'compose.identity.yaml'),
      '-f',
      join(process.env.BFF_SOURCE, 'compose.identity.verify.yaml'),
      ...(process.env.LIFE_LINUX_HOST === '1'
        ? ['-f', join(process.env.BFF_SOURCE, 'compose.identity.linux.yaml')]
        : []),
      ...args,
    ];
  }
  function compose(...args) {
    return execFileSync('docker', composeArgs(...args), {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  }
  async function composeAsync(...args) {
    return (
      await promisify(execFile)('docker', composeArgs(...args), {
        encoding: 'utf8',
        maxBuffer: 8 * 1024 * 1024,
      })
    ).stdout;
  }
  async function verifyHostRoute(url) {
    await composeAsync(
      'exec',
      '-T',
      'identity',
      'node',
      '-e',
      `fetch(${JSON.stringify(url)},{signal:AbortSignal.timeout(5000)}).then(r=>{if(r.status!==204)throw Error('Deletion proxy unreachable')})`,
    );
  }
  async function poll(check) {
    let last;
    for (let attempt = 0; attempt < 60; attempt++) {
      try {
        return await check();
      } catch (error) {
        last = error;
      }
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
    throw last;
  }
  function sanitized(text) {
    return text
      .split('\n')
      .filter(
        (line) =>
          !/password|secret|authorization|cookie|token|bearer/i.test(line) &&
          /error|fail|signal|oom|killed|ready|listen|start|exit|node\.js|\bnx\b|graph|lock|nodemon|\s+at\s/i.test(
            line,
          ),
      )
      .map((line) =>
        line
          .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[redacted-email]')
          .replace(/(https?:\/\/[^\s?]+)\?[^\s]+/g, '$1?[redacted]')
          .replace(/[A-Za-z0-9_-]{32,}/g, '[redacted]'),
      )
      .join('\n');
  }
  async function failureEvidence() {
    try {
      const raw = compose('ps', '-a', '--format', 'json').trim();
      const services = raw.startsWith('[')
        ? JSON.parse(raw)
        : raw
            .split('\n')
            .filter(Boolean)
            .map((line) => JSON.parse(line));
      const id = compose('ps', '-a', '-q', 'identity').trim();
      assert.match(id, /^[a-f0-9]{12,64}$/);
      const runtime = JSON.parse(
        execFileSync('docker', ['inspect', '--format', '{{json .State}}', id], {
          encoding: 'utf8',
        }),
      );
      const data = {
        project: run.project,
        providerPatched: process.env.LIFE_PROVIDER_PATCHED === '1',
        services: services.map(({ Service, State, Health, ExitCode }) => ({
          service: Service,
          state: State,
          health: Health,
          exitCode: ExitCode,
        })),
        identity: {
          status: runtime.Status,
          oomKilled: runtime.OOMKilled,
          exitCode: runtime.ExitCode,
          error: sanitized(runtime.Error ?? ''),
          startedAt: runtime.StartedAt,
          finishedAt: runtime.FinishedAt,
          health: runtime.Health?.Status,
          healthChecks: runtime.Health?.Log?.map(({ Start, End, ExitCode, Output }) => ({
            start: Start,
            end: End,
            exitCode: ExitCode,
            output: sanitized(Output),
          })),
        },
        identityLog: sanitized(
          compose('logs', '--no-color', '--timestamps', '--tail', '150', 'identity'),
        ),
      };
      await writeFile(join(evidence, 'runtime-failure.json'), JSON.stringify(data, null, 2));
      console.error('Sanitized runtime evidence:', join(evidence, 'runtime-failure.json'));
    } catch {
      console.error('Runtime failure evidence could not be collected.');
    }
  }
  return {
    state,
    run,
    source,
    identity,
    inbox,
    apps,
    evidence,
    compose,
    composeAsync,
    verifyHostRoute,
    poll,
    failureEvidence,
  };
}
