const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { describe, test } = require('node:test');
const { parse } = require('yaml');
const { main, previewsToRemove, pullStateReader } = require('./pr-previews.cjs');

describe('previewsToRemove', () => {
  test('removes its own preview and those of closed pull requests, keeping open and unknown ones', async () => {
    const states = { 100: 'closed', 103: 'closed', 306: 'closed', 320: 'open' };
    const asked = [];
    const remove = await previewsToRemove(
      ['pr-306', 'pr-320', 'pr-103', 'pr-999', 'pr-100', 'notes', 'pr-12a'],
      317,
      async (number) => {
        asked.push(number);
        return states[number] ?? null;
      },
    );
    assert.deepEqual(remove, ['pr-100', 'pr-103', 'pr-306', 'pr-317']);
    assert.deepEqual(asked, [306, 320, 103, 999, 100]);
  });

  test('removes its own preview without asking about it', async () => {
    assert.deepEqual(
      await previewsToRemove(['pr-317'], 317, async () => assert.fail('asked for a state')),
      ['pr-317'],
    );
  });
});

describe('pullStateReader', () => {
  const respond = (status, body) => async () => ({
    ok: status === 200,
    status,
    json: async () => body,
  });

  test('reads the state through the API with the token', async () => {
    const calls = [];
    const stateOf = pullStateReader({
      apiUrl: 'https://api.example',
      repository: 'owner/repo',
      token: 'token',
      fetchImpl: async (url, options) => {
        calls.push([url, options.headers.authorization]);
        return respond(200, { state: 'closed' })();
      },
    });
    assert.equal(await stateOf(306), 'closed');
    assert.deepEqual(calls, [['https://api.example/repos/owner/repo/pulls/306', 'Bearer token']]);
  });

  test('keeps a preview it can not read, warning unless the pull request is missing', async () => {
    const warnings = [];
    const reader = (fetchImpl) =>
      pullStateReader({
        apiUrl: '',
        repository: 'o/r',
        token: '',
        fetchImpl,
        warn: (message) => warnings.push(message),
      });
    assert.equal(await reader(respond(404))(1), null);
    assert.equal(await reader(respond(502))(2), null);
    assert.equal(
      await reader(async () => {
        throw new Error('offline');
      })(3),
      null,
    );
    assert.deepEqual(warnings, [
      'Keeping pr-2: reading the PR returned HTTP 502.',
      'Keeping pr-3: offline',
    ]);
  });
});

describe('main', () => {
  const run = async (args, states = {}) => {
    let out = '';
    await main(args, {
      env: { GITHUB_REPOSITORY: 'o/r', GH_TOKEN: 't' },
      fetchImpl: async (url) => {
        const state = states[url.split('/').pop()];
        return { ok: Boolean(state), status: state ? 200 : 404, json: async () => ({ state }) };
      },
      out: { write: (text) => (out += text) },
    });
    return out;
  };

  test('lists the directories of the previews to remove, one per line', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'previews-'));
    try {
      for (const name of ['pr-100', 'pr-317', 'pr-320']) mkdirSync(path.join(dir, name));
      writeFileSync(path.join(dir, 'pr-103'), '');
      assert.equal(
        await run(['317', dir], { 100: 'closed', 103: 'closed', 320: 'open' }),
        'pr-100\npr-317\n',
      );
    } finally {
      rmSync(dir, { recursive: true });
    }
  });

  test('lists only its own preview when gh-pages has no previews', async () => {
    assert.equal(await run(['317', path.join(tmpdir(), 'no-such-previews')]), 'pr-317\n');
  });

  test('rejects a missing pull request number', async () => {
    await assert.rejects(run(['', 'previews']), /Not a pull request number/);
  });
});

describe('cleanup workflow', () => {
  const workflow = (name) =>
    parse(readFileSync(path.resolve(__dirname, '..', 'workflows', name), 'utf8'));

  test('cleanup reads the other pull requests after fetching the tip on every attempt', () => {
    const step = workflow('cleanup-pr-preview.yml').jobs.cleanup.steps.find((candidate) =>
      /pr-previews\.cjs/.test(candidate.run ?? ''),
    );
    assert.ok(step, 'a cleanup step runs pr-previews.cjs');
    assert.equal(step.env.GH_TOKEN, '${{ github.token }}');
    const order = [
      'for attempt in',
      'git fetch origin gh-pages',
      'node .github/scripts/pr-previews.cjs',
    ];
    const at = order.map((text) => step.run.indexOf(text));
    assert.ok(
      at.every((index, i) => index >= 0 && (i === 0 || index > at[i - 1])),
      at.join(' '),
    );
    assert.match(step.run, /push origin HEAD:refs\/heads\/gh-pages/);
    assert.doesNotMatch(
      step.run,
      /push[^\n]*(--force|\s-f\b|\+HEAD)/,
      'pushes only as a fast-forward',
    );
  });

  test('comments on the pull request only after removing a preview', () => {
    const { steps } = workflow('cleanup-pr-preview.yml').jobs.cleanup;
    const remove = steps.find((step) => /pr-previews\.cjs/.test(step.run ?? ''));
    assert.match(
      remove.run,
      /push origin[^\n]*\n[^\n]*\n\s*echo "removed=true" >> "\$GITHUB_OUTPUT"/,
    );
    const comment = steps.find((step) => step.name === 'Comment PR');
    assert.equal(comment.if, `steps.${remove.id}.outputs.removed == 'true'`);
  });
});

describe('the site address', () => {
  const file = path.resolve(__dirname, '..', 'workflows', 'deploy-pages.yml');
  const { address, site } = parse(readFileSync(file, 'utf8')).jobs;
  const read = address.steps.find((step) => step.id === 'pages');
  const hasBash = !spawnSync('bash', ['--version']).error;

  /** Runs the step that reads the address, with `gh` answering `htmlUrl`, and returns its outputs. */
  function readAddress(t, htmlUrl) {
    const directory = mkdtempSync(path.join(tmpdir(), 'life-pages-address-'));
    t.after(() => rmSync(directory, { recursive: true, force: true }));
    const output = path.join(directory, 'output');
    writeFileSync(output, '');
    const result = spawnSync('bash', ['-ec', `gh() { printf '%s\\n' "$HTML_URL"; }\n${read.run}`], {
      encoding: 'utf8',
      env: { ...process.env, HTML_URL: htmlUrl, GITHUB_OUTPUT: output, REPO: 'owner/repo' },
    });
    return { status: result.status, outputs: readFileSync(output, 'utf8'), stdout: result.stdout };
  }

  test('comes from the Pages settings, and no workflow builds a github.io address', () => {
    assert.equal(address.permissions.pages, 'read');
    assert.match(read.run, /gh api "repos\/\$REPO\/pages" --jq \.html_url/);
    assert.equal(address.outputs.url, '${{ steps.pages.outputs.url }}');
    assert.equal(site.uses, './.github/workflows/site.yml');
    assert.equal(site.with['site-url'], '${{ needs.address.outputs.url }}');
    assert.doesNotMatch(readFileSync(file, 'utf8'), /github\.io/);
  });

  test('gives the address with a trailing slash', { skip: !hasBash }, (t) => {
    for (const [htmlUrl, url] of [
      ['https://owner.github.io/repo/', 'https://owner.github.io/repo/'],
      ['https://example.org', 'https://example.org/'],
      ['https://example.org/a/b', 'https://example.org/a/b/'],
    ]) {
      assert.equal(readAddress(t, htmlUrl).outputs, `url=${url}\n`, htmlUrl);
    }
  });

  test('fails without an https address', { skip: !hasBash }, (t) => {
    for (const htmlUrl of ['', 'http://example.org/']) {
      const { status, outputs } = readAddress(t, htmlUrl);
      assert.equal(status, 1, htmlUrl);
      assert.equal(outputs, '');
    }
  });
});

describe('the moved notice release', () => {
  const file = path.resolve(__dirname, '..', 'workflows', 'deploy-pages.yml');
  const workflow = parse(readFileSync(file, 'utf8'));
  const { address, site, deploy } = workflow.jobs;
  const hasBash = !spawnSync('bash', ['--version']).error;

  test(
    'builds the site with the notice and its last day, 90 days after the run',
    { skip: !hasBash },
    (t) => {
      const step = address.steps.find((candidate) => candidate.id === 'notice');
      const directory = mkdtempSync(path.join(tmpdir(), 'life-pages-notice-'));
      t.after(() => rmSync(directory, { recursive: true, force: true }));
      const output = path.join(directory, 'output');
      writeFileSync(output, '');
      const result = spawnSync('bash', ['-ec', step.run], {
        encoding: 'utf8',
        env: { ...process.env, MOVED_TO: workflow.env.MOVED_TO, GITHUB_OUTPUT: output },
      });
      assert.equal(result.status, 0, result.stderr);
      const until = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
      assert.equal(
        readFileSync(output, 'utf8'),
        `to=https://game-of-life.jnyeholt.io/\nuntil=${until}\n`,
      );
      assert.equal(address.outputs['moved-to'], '${{ steps.notice.outputs.to }}');
      assert.equal(address.outputs['moved-until'], '${{ steps.notice.outputs.until }}');
      assert.equal(site.with['moved-to'], '${{ needs.address.outputs.moved-to }}');
      assert.equal(site.with['moved-until'], '${{ needs.address.outputs.moved-until }}');
    },
  );

  test('replaces everything on gh-pages, PR previews included', () => {
    const step = deploy.steps.find((candidate) => /gh-pages-out/.test(candidate.run ?? ''));
    assert.match(
      step.run,
      /find gh-pages-out -mindepth 1 -maxdepth 1 ! -name '\.git' -exec rm -rf \{\} \+/,
    );
    assert.doesNotMatch(step.run, /! -name '(previews|pr-preview)'/);
  });
});
