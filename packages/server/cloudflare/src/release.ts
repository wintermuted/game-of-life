import { containerEnvironment, publicKeys, secretKeys, type RuntimeEnv } from './config.js';

/** The only public origin the hosted app may use. */
export const approvedOrigin = 'https://game-of-life-development.wintermuted.workers.dev';
/** The only Player Character issuer URL the hosted app may use. */
export const approvedIssuer =
  'https://player-character-hosted-development.wintermuted.workers.dev/api/auth';
/** The only Cloudflare account ID releases may deploy to. */
export const knownAccount = 'a309a3b40a4ea0e79eb00215b827da37';
/** The only Cloudflare Worker name releases may deploy. */
export const workerName = 'game-of-life-development';

/** The public, non-secret inputs of a hosted release. */
interface ReleaseInputs {
  /** The Cloudflare account ID. */
  accountId: string;
  /** The Cloudflare Worker name. */
  workerName: string;
  /** The public container configuration, keyed by the names in `publicKeys`. */
  life: Record<string, string>;
}

/** Returns whether a value is a non-null, non-array object. */
function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Validates the public release inputs against the approved account, Worker, origins and an
 * isolated pooled Neon database for the `life_runtime` role.
 *
 * @returns A copy of the inputs with only the known fields.
 * @throws `Error` if the inputs have missing, unknown or empty fields, or a different account
 * or Worker.
 * @throws `Error` if the origin or issuer isn't approved, or the database host or name isn't an
 * isolated pooled Neon consumer database.
 * @throws `Error` if `PGUSER` isn't `life_runtime`.
 */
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

/**
 * Validates the runtime secrets of a hosted release.
 *
 * @returns A copy with exactly the managed secret keys.
 * @throws `Error` if the value doesn't have exactly the five managed secret keys with non-empty
 * string values.
 */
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

/**
 * Returns the Wrangler configuration for a hosted release, after revalidating the inputs,
 * secrets and resulting container environment.
 *
 * The secrets are validated but not included in the result.
 *
 * @param input - The public release inputs.
 * @param secrets - The runtime secrets.
 * @param revision - The configuration revision, such as `{sha}.{runId}.1`.
 * @param template - The Wrangler configuration template to extend.
 * @returns The template with the account, Worker name, `workers.dev` route on, preview URLs
 * off and the revision and public configuration as variables.
 */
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
