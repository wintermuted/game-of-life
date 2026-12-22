const assert = require('node:assert/strict');
const { readFileSync, readdirSync } = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { parse } = require('yaml');
const { playwrightImage } = require('./playwright-image.cjs');

const directory = path.resolve(__dirname, '..', 'workflows');
const workflows = readdirSync(directory)
  .filter((name) => /\.ya?ml$/.test(name))
  .map((name) => ({ name, text: readFileSync(path.join(directory, name), 'utf8') }));
const read = (name) => workflows.find((workflow) => workflow.name === name).text;

test("every Playwright image is the lockfile's version", () => {
  const references = workflows.flatMap(({ name, text }) =>
    [...text.matchAll(/mcr\.microsoft\.com\/playwright:\S+/g)].map((match) => ({
      name,
      image: match[0],
    })),
  );
  assert.ok(references.length > 0);
  for (const { name, image } of references) {
    assert.equal(image, playwrightImage(), `${name} uses ${image}; update it with the lockfile`);
  }
});

test('browser jobs run Chromium from the Playwright image', () => {
  const { jobs } = parse(read('run-tests.yml'));
  for (const job of ['accessibility', 'pseudo-locales']) {
    assert.deepEqual(
      jobs[job].container,
      { image: playwrightImage(), options: '--user 1001 --ipc=host' },
      job,
    );
    assert.ok(
      jobs[job].steps.some((step) => step.run === 'node .github/scripts/playwright-image.cjs'),
      `${job} checks the image's Chromium`,
    );
  }
  const identity = parse(read('identity-e2e.yml')).jobs.browser.steps.map((step) => step.run ?? '');
  const check = identity.findIndex((run) => run.includes('.github/scripts/playwright-image.cjs'));
  const serve = identity.findIndex((run) => run.includes('run-server'));
  const firstBrowser = identity.findIndex((run) => run.includes('verify-boards.spec.mjs'));
  assert.ok(check >= 0 && check < serve && serve < firstBrowser);
  assert.match(identity[serve], /PLAYWRIGHT_WS_ENDPOINT=/);
});

test('only hosted acceptance installs browsers or system libraries', () => {
  const installing = workflows
    .filter(({ text }) => /playwright install|install-deps|apt-get|apt install/.test(text))
    .map(({ name }) => name);
  // Hosted acceptance can only run against the hosted environment; see its comment.
  assert.deepEqual(installing, ['hosted-acceptance.yml']);
});
