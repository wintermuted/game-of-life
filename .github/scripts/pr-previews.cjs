// Decides which pull request previews on gh-pages a closing pull request's cleanup removes.
//
// Pull requests no longer get GitHub Pages previews: since #348 they're published on Cloudflare.
// cleanup-pr-preview.yml stays until the old address becomes a notice, so the Pages previews made
// before the move are still removed when their pull requests close.
//
// The cleanup workflow runs this file as a command on each push attempt, after fetching the
// gh-pages tip it will push onto, to list the previews it removes. Other pull requests' previews
// aren't under the cleanup's lock, so it reads their states after that fetch, and a pull request
// reopened since the last attempt keeps its preview. A push after the fetch rejects the cleanup's
// fast-forward push, and the next attempt reads the states again.

const { existsSync, readdirSync } = require('node:fs');

const PREVIEW = /^pr-(\d+)$/;

/**
 * Returns the preview directories a closing pull request's cleanup removes: its own, and every
 * other `pr-<number>` whose pull request is closed. `stateOf(number)` resolves to the pull
 * request's state, or null when there's no such pull request, whose preview is kept.
 */
async function previewsToRemove(names, ownNumber, stateOf) {
  const own = `pr-${ownNumber}`;
  const remove = new Set([own]);
  for (const name of names) {
    const match = PREVIEW.exec(name);
    if (!match || name === own) continue;
    if ((await stateOf(Number(match[1]))) === 'closed') remove.add(name);
  }
  return [...remove].sort((a, b) => Number(PREVIEW.exec(a)[1]) - Number(PREVIEW.exec(b)[1]));
}

/**
 * Returns a `stateOf` for previewsToRemove() that reads pull requests through the REST API. It
 * resolves to null, which keeps the preview, when the pull request doesn't exist or can't be read,
 * and reports the failures other than a 404 through `warn`.
 */
function pullStateReader({ apiUrl, repository, token, fetchImpl = fetch, warn = console.error }) {
  return async (number) => {
    try {
      const response = await fetchImpl(`${apiUrl}/repos/${repository}/pulls/${number}`, {
        headers: { accept: 'application/vnd.github+json', authorization: `Bearer ${token}` },
      });
      if (response.ok) return (await response.json()).state;
      if (response.status !== 404) {
        warn(`Keeping pr-${number}: reading the PR returned HTTP ${response.status}.`);
      }
    } catch (error) {
      warn(`Keeping pr-${number}: ${error.message}`);
    }
    return null;
  };
}

/**
 * Writes, one per line, the previews in `dir` that pull request `ownNumber`'s cleanup removes.
 * Reads the repository and token from `GITHUB_REPOSITORY` and `GH_TOKEN`.
 *
 * @throws `Error` if `ownNumber` isn't a pull request number.
 */
async function main([ownNumber, dir], { env = process.env, fetchImpl, out = process.stdout } = {}) {
  if (!/^\d+$/.test(ownNumber ?? '')) throw new Error(`Not a pull request number: ${ownNumber}`);
  const names = existsSync(dir)
    ? readdirSync(dir, { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map((entry) => entry.name)
    : [];
  const stateOf = pullStateReader({
    apiUrl: env.GITHUB_API_URL ?? 'https://api.github.com',
    repository: env.GITHUB_REPOSITORY,
    token: env.GH_TOKEN,
    fetchImpl,
  });
  for (const name of await previewsToRemove(names, Number(ownNumber), stateOf)) {
    out.write(`${name}\n`);
  }
}

if (require.main === module) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}

module.exports = { main, previewsToRemove, pullStateReader };
