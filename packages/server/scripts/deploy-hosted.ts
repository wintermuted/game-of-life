import { readFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { releaseConfiguration } from '../cloudflare/src/release.js';
import { verifyReleaseEvidence } from './release-evidence/verify.js';

if (
  process.env.GITHUB_ACTIONS !== 'true' ||
  process.env.GITHUB_REF !== 'refs/heads/master' ||
  process.env.GITHUB_EVENT_NAME !== 'workflow_dispatch' ||
  process.env.GITHUB_RUN_ATTEMPT !== '1' ||
  !process.env.RUNNER_TEMP ||
  !process.env.CLOUDFLARE_API_TOKEN
)
  throw new Error('Deployment is restricted to the protected master CI release runner.');
await verifyReleaseEvidence();
const configUrl = new URL('../cloudflare/wrangler.generated.json', import.meta.url);
const config = JSON.parse(await readFile(configUrl, 'utf8'));
const secretPath = join(process.env.RUNNER_TEMP, 'life-runtime-secrets.json');
const secrets = JSON.parse(await readFile(secretPath, 'utf8'));
const checked = releaseConfiguration(
  {
    accountId: config.account_id,
    workerName: config.name,
    life: config.vars?.LIFE_CONFIG,
  },
  secrets,
  config.vars?.CONFIG_REVISION,
  JSON.parse(
    await readFile(new URL('../cloudflare/wrangler.example.json', import.meta.url), 'utf8'),
  ),
);
if (
  JSON.stringify(checked) !== JSON.stringify(config) ||
  config.vars.CONFIG_REVISION !== `${process.env.GITHUB_SHA}.${process.env.GITHUB_RUN_ID}.1` ||
  !isDeepStrictEqual(
    {
      accountId: config.account_id,
      workerName: config.name,
      life: config.vars.LIFE_CONFIG,
    },
    JSON.parse(process.env.HOSTED_INPUTS_JSON ?? ''),
  )
)
  throw new Error('Prepared release does not match the reviewed template and immutable CI source.');
const require = createRequire(new URL('../cloudflare/package.json', import.meta.url));
const wrangler = resolve(dirname(require.resolve('wrangler/package.json')), 'bin', 'wrangler.js');
const deploymentEnvironment = { ...process.env };
delete deploymentEnvironment.GH_TOKEN;
delete deploymentEnvironment.PROVIDER_EVIDENCE_READ_TOKEN;
const result = spawnSync(
  process.execPath,
  [wrangler, 'deploy', '--config', fileURLToPath(configUrl), '--secrets-file', secretPath],
  {
    stdio: 'inherit',
    env: {
      ...deploymentEnvironment,
      CLOUDFLARE_LOAD_DEV_VARS_FROM_DOT_ENV: 'false',
      WRANGLER_SEND_METRICS: 'false',
    },
  },
);
if (result.error || result.status !== 0)
  throw new Error(
    'Deployment failed or was interrupted. Inspect actual Cloudflare state before retrying.',
  );
