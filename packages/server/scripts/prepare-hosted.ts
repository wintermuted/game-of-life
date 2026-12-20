import { readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { releaseInputs, releaseSecrets, releaseConfiguration } from '../cloudflare/src/release.js';
import { verifyReleaseEvidence } from './release-evidence/verify.js';

/**
 * Prepares the approved hosted release configuration on the protected CI release runner.
 *
 * Verifies the release evidence, validates `HOSTED_INPUTS_JSON` and `HOSTED_RUNTIME_SECRETS`,
 * masks each secret in the GitHub Actions log, and writes `cloudflare/wrangler.generated.json`
 * and `$RUNNER_TEMP/life-runtime-secrets.json` with mode `0600`. Fails if either file already
 * exists, so it is not safe to call twice. It creates no resources and doesn't deploy.
 *
 * @param env - The process environment. Defaults to `process.env`.
 * @param verify - Verifies the release evidence. Defaults to {@link verifyReleaseEvidence}.
 * @throws `Error` if the run is not a first-attempt `master` dispatch with an approval reference
 * and `RUNNER_TEMP`.
 * @throws `Error` if the inputs or secrets are missing or not valid JSON.
 * @throws `Error` if `GITHUB_SHA` or `GITHUB_RUN_ID` is invalid.
 */
export async function prepareHosted(
  env: NodeJS.ProcessEnv = process.env,
  verify: (environment: NodeJS.ProcessEnv) => Promise<void> = verifyReleaseEvidence,
): Promise<void> {
  if (
    env.GITHUB_ACTIONS !== 'true' ||
    env.GITHUB_REF !== 'refs/heads/master' ||
    env.GITHUB_EVENT_NAME !== 'workflow_dispatch' ||
    !env.RUNNER_TEMP ||
    env.GITHUB_RUN_ATTEMPT !== '1' ||
    !env.HOSTED_APPROVAL_REFERENCE?.trim()
  )
    throw new Error('CI preparation requires the protected first-attempt master release runner.');
  await verify(env);
  let input: unknown;
  let secrets: unknown;
  try {
    input = JSON.parse(env.HOSTED_INPUTS_JSON ?? '');
    secrets = JSON.parse(env.HOSTED_RUNTIME_SECRETS ?? '');
  } catch {
    throw new Error('Missing or invalid protected release inputs.');
  }
  const approved = releaseInputs(input);
  const credentials = releaseSecrets(secrets);
  for (const value of Object.values(credentials)) {
    console.log(
      `::add-mask::${value.replaceAll('%', '%25').replaceAll('\r', '%0D').replaceAll('\n', '%0A')}`,
    );
  }
  const sha = env.GITHUB_SHA ?? '';
  const run = env.GITHUB_RUN_ID ?? '';
  if (!/^[a-f0-9]{40}$/.test(sha) || !/^[1-9]\d*$/.test(run))
    throw new Error('Immutable source/run identity missing.');
  const template = JSON.parse(
    await readFile(new URL('../cloudflare/wrangler.example.json', import.meta.url), 'utf8'),
  );
  const config = releaseConfiguration(approved, credentials, `${sha}.${run}.1`, template);
  await writeFile(
    new URL('../cloudflare/wrangler.generated.json', import.meta.url),
    JSON.stringify(config, null, 2) + '\n',
    { mode: 0o600, flag: 'wx' },
  );
  await writeFile(join(env.RUNNER_TEMP, 'life-runtime-secrets.json'), JSON.stringify(credentials), {
    mode: 0o600,
    flag: 'wx',
  });
  console.log('Prepared approved CI inputs; no resource creation or deployment performed.');
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url)
  await prepareHosted();
