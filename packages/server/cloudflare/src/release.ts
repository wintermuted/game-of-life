import { containerEnvironment, publicKeys, secretKeys, type RuntimeEnv } from './config.js';

export const approvedOrigin = 'https://game-of-life-development.wintermuted.workers.dev';
export const approvedIssuer =
  'https://player-character-hosted-development.wintermuted.workers.dev/api/auth';
export const knownAccount = 'a309a3b40a4ea0e79eb00215b827da37';
export const workerName = 'game-of-life-development';

interface ReleaseInputs {
  accountId: string;
  workerName: string;
  life: Record<string, string>;
}

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function releaseInputs(value: unknown): ReleaseInputs {
  if (
    !record(value) ||
    Object.keys(value).sort().join(',') !== 'accountId,life,workerName' ||
    value.accountId !== knownAccount ||
    value.workerName !== workerName ||
    !record(value.life) ||
    Object.keys(value.life).sort().join(',') !== [...publicKeys].sort().join(',') ||
    Object.values(value.life).some((item) => typeof item !== 'string' || !item)
  )
    throw new Error(
      'Release inputs must identify the selected consumer target and public configuration.',
    );
  const life: Record<string, string> = {};
  for (const [key, item] of Object.entries(value.life)) {
    if (typeof item !== 'string') throw new Error('Invalid public configuration.');
    life[key] = item;
  }
  if (
    life.GAME_OF_LIFE_ORIGIN !== approvedOrigin ||
    life.GAME_OF_LIFE_ISSUER !== approvedIssuer ||
    !/^[a-z0-9.-]+-pooler\.[a-z0-9.-]+\.neon\.tech$/.test(life.PGHOST ?? '') ||
    !/^[a-z][a-z0-9_]{0,62}$/.test(life.PGDATABASE ?? '') ||
    ['identity', 'postgres', 'template0', 'template1'].includes(life.PGDATABASE)
  )
    throw new Error(
      'Use the exact selected HTTPS origins and an isolated pooled Neon consumer database.',
    );
  if (life.PGUSER !== 'life_runtime')
    throw new Error('Release requires the restricted consumer runtime role.');
  return { accountId: knownAccount, workerName, life };
}

export function releaseSecrets(value: unknown): Pick<RuntimeEnv, (typeof secretKeys)[number]> {
  if (
    !record(value) ||
    Object.keys(value).length !== secretKeys.length ||
    Object.keys(value).some((key) => !secretKeys.some((allowed) => allowed === key)) ||
    secretKeys.some((key) => typeof value[key] !== 'string' || !value[key])
  )
    throw new Error(
      'Provide exactly the five managed consumer secrets, never migration or API credentials.',
    );
  return Object.fromEntries(secretKeys.map((key) => [key, value[key]])) as Pick<
    RuntimeEnv,
    (typeof secretKeys)[number]
  >;
}

export function releaseConfiguration(
  input: ReleaseInputs,
  secrets: Pick<RuntimeEnv, (typeof secretKeys)[number]>,
  revision: string,
  template: Record<string, unknown>,
): Record<string, unknown> {
  // Revalidate at the deployment boundary; preparation alone is not authorization.
  const approved = releaseInputs(input);
  const credentials = releaseSecrets(secrets);
  containerEnvironment({ LIFE_CONFIG: approved.life, CONFIG_REVISION: revision, ...credentials });
  return {
    ...template,
    account_id: approved.accountId,
    name: approved.workerName,
    workers_dev: true,
    preview_urls: false,
    vars: { CONFIG_REVISION: revision, LIFE_CONFIG: approved.life },
  };
}
