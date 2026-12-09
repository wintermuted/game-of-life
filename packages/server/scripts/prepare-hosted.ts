import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { releaseInputs, releaseSecrets, releaseConfiguration } from '../cloudflare/src/release.js';

if (
  process.env.GITHUB_ACTIONS !== 'true' ||
  process.env.GITHUB_REF !== 'refs/heads/master' ||
  process.env.GITHUB_EVENT_NAME !== 'workflow_dispatch' ||
  !process.env.RUNNER_TEMP ||
  process.env.HOSTED_APPROVAL_REFERENCE !== process.env.REQUESTED_APPROVAL_REFERENCE ||
  !process.env.HOSTED_APPROVAL_REFERENCE?.trim() ||
  process.env.MIGRATION_VERIFIED !== 'true'
)
  throw new Error(
    'CI preparation requires protected spending approval and separately verified migration/isolation.',
  );

let input: unknown;
let secrets: unknown;
try {
  input = JSON.parse(process.env.HOSTED_INPUTS_JSON ?? '');
  secrets = JSON.parse(process.env.HOSTED_RUNTIME_SECRETS ?? '');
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
const sha = process.env.GITHUB_SHA ?? '';
const run = process.env.GITHUB_RUN_ID ?? '';
const attempt = process.env.GITHUB_RUN_ATTEMPT ?? '';
if (!/^[a-f0-9]{40,64}$/.test(sha) || !/^\d+$/.test(run) || !/^\d+$/.test(attempt))
  throw new Error('Immutable source/run identity missing.');
const template = JSON.parse(
  await readFile(new URL('../cloudflare/wrangler.example.json', import.meta.url), 'utf8'),
);
const config = releaseConfiguration(approved, credentials, `${sha}.${run}.${attempt}`, template);
await writeFile(
  new URL('../cloudflare/wrangler.generated.json', import.meta.url),
  JSON.stringify(config, null, 2) + '\n',
  { mode: 0o600, flag: 'wx' },
);
await writeFile(
  join(process.env.RUNNER_TEMP, 'life-runtime-secrets.json'),
  JSON.stringify(credentials),
  { mode: 0o600, flag: 'wx' },
);
console.log('Prepared approved CI inputs; no resource creation or deployment performed.');
