// Decides which pull request previews on gh-pages may be written or should be removed.
//
// The Pages workflow's preview job calls previewIsCurrent() before it pushes a preview, inside the
// pull request's pages-pr-<number> concurrency group, which the cleanup shares. So a cleanup can't
// run between the preview job's check and its push.
//
// The cleanup workflow runs this file as a command on each push attempt, after fetching the
// gh-pages tip it will push onto, to list the previews it removes. Other pull requests' previews
// aren't under the cleanup's lock, so it reads their states after that fetch: a preview in the
// fetched tip was pushed by a job that saw its pull request open, so a reopened pull request keeps
// its preview, and one pushed after the fetch rejects the cleanup's fast-forward push and the next
// attempt reads the states again.

const { existsSync, readdirSync } = require('node:fs');

const PREVIEW = /^pr-(\d+)$/;

/**
 * Whether a preview job may still push: its pull request is open and still at the head the job
 * built. Otherwise the pull request has closed, and its cleanup may already have run, or a newer
 * commit's run will deploy instead.
 */
function previewIsCurrent(pr, headSha) {
  if (pr.state !== 'open') {
    return { current: false, reason: `PR #${pr.number} is ${pr.merged ? 'merged' : pr.state}.` };
  }
  if (pr.head.sha !== headSha) {
    return {
      current: false,
      reason: `PR #${pr.number} is now at ${pr.head.sha}, not ${headSha}.`,
    };
  }
  return { current: true, reason: `PR #${pr.number} is open at ${headSha}.` };
}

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

module.exports = { main, previewIsCurrent, previewsToRemove, pullStateReader };
