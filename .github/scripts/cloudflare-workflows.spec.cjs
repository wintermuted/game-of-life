const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} = require('node:fs');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { describe, test } = require('node:test');
const { parse } = require('yaml');

const root = path.resolve(__dirname, '..', '..');
const workflows = path.join(root, '.github', 'workflows');
const workflow = (name) => parse(readFileSync(path.join(workflows, name), 'utf8'));
const wrangler = readFileSync(path.join(root, 'wrangler.jsonc'), 'utf8');
const assets = /"directory":\s*"\.\/([^"]+)"/.exec(wrangler)[1];
const domain = /"pattern":\s*"([^"]+)",\s*"custom_domain":\s*true/.exec(wrangler)[1];
const address = `https://${domain}/`;

const ci = workflow('run-tests.yml');
const preview = workflow('cloudflare-preview.yml');
const cleanup = workflow('cloudflare-preview-cleanup.yml');

/** Every job that can read the `cloudflare` environment, as `file: job` with the job. */
const tokenJobs = readdirSync(workflows)
  .filter((file) => /\.ya?ml$/.test(file))
  .flatMap((file) =>
    Object.entries(workflow(file).jobs ?? {})
      .filter(([, job]) => (job.environment?.name ?? job.environment) === 'cloudflare')
      .map(([name, job]) => [`${file}: ${name}`, job]),
  );

const isCheckout = (step) => /^actions\/checkout@/.test(step.uses ?? '');
const isDownload = (step) => /^actions\/download-artifact@/.test(step.uses ?? '');
const readsToken = (step) => /secrets\.CLOUDFLARE_API_TOKEN/.test(JSON.stringify(step.env ?? {}));

describe('the Cloudflare workflows', () => {
  test('only the deploy, the preview and its cleanup can read the cloudflare environment', () => {
    assert.deepEqual(tokenJobs.map(([name]) => name).sort(), [
      'cloudflare-preview-cleanup.yml: cleanup',
      'cloudflare-preview.yml: preview',
      'run-tests.yml: cloudflare',
    ]);
  });

  test('run only Wrangler, with the default branch config and no pull request code', () => {
    for (const [name, job] of tokenJobs) {
      assert.doesNotMatch(JSON.stringify(job.env ?? {}), /secrets\./, `${name} has no job secrets`);
      for (const step of job.steps) {
        const label = `${name}, ${step.name ?? step.uses}`;
        assert.doesNotMatch(step.run ?? '', /\$\{\{|npm (?:ci|install|run)\b/, label);
        if (isCheckout(step)) {
          assert.deepEqual(step.with['sparse-checkout'].trim().split('\n'), [
            'wrangler.jsonc',
            'package-lock.json',
            '.nvmrc',
          ]);
          assert.equal(step.with['sparse-checkout-cone-mode'], false, label);
          assert.equal(step.with['persist-credentials'], false, label);
          assert.equal(step.with.ref, undefined, `${label} checks out the default branch`);
        }
        if (readsToken(step)) {
          assert.match(step.run, /npx --yes "wrangler@\$version" (?:deploy|preview)/, label);
        }
      }
      assert.ok(job.steps.some(readsToken), `${name} runs Wrangler with the token`);
    }
    assert.deepEqual(Object.keys(preview.on), ['workflow_run']);
    assert.deepEqual(Object.keys(cleanup.on), ['pull_request_target']);
  });

  test('deploy only the site the run built, from master at its head', () => {
    const deploy = ci.jobs.cloudflare;
    assert.match(deploy.if, /github\.event_name == 'push' && github\.ref == 'refs\/heads\/master'/);
    const check = deploy.steps.find((step) => step.id === 'current');
    assert.match(check.run, /gh api "repos\/\$REPO\/commits\/master"/);
    for (const step of deploy.steps.slice(deploy.steps.indexOf(check) + 1)) {
      assert.equal(step.if, "steps.current.outputs.current == 'true'", step.name);
    }
  });

  test('publish the site artifact from the folder Wrangler serves', () => {
    const upload = workflow('site.yml').jobs.build.steps.find((step) =>
      /^actions\/upload-artifact@/.test(step.uses ?? ''),
    );
    assert.deepEqual([upload.with.name, upload.with.path], ['site', assets]);
    assert.equal(
      upload.with['include-hidden-files'],
      true,
      'keeps hidden files such as .assetsignore',
    );
    for (const [name, job] of tokenJobs) {
      for (const step of job.steps.filter(isDownload)) {
        assert.deepEqual([step.with.name, step.with.path], ['site', assets], name);
      }
    }
    assert.deepEqual(preview.on.workflow_run.workflows, [ci.name]);
  });

  test('build for and check the address Wrangler serves, including /play', () => {
    assert.equal(ci.jobs.site.with['site-url'], address);
    assert.equal(ci.jobs.cloudflare.environment.url, address);
    const health = ci.jobs['cloudflare-health'];
    assert.deepEqual(health.permissions, {});
    const [check] = health.steps;
    assert.ok(check.run.includes(`url="${address}$1"`));
    assert.match(check.run, /status="\$\(curl [^\n]*\|\| true\)"/, 'retries a connection error');
    assert.match(check.run, /\[ "\$status" = "200" \] && grep -qF -- "\$2" response/);
    assert.doesNotMatch(check.run, /curl[^\n]*\s-L\b/, 'requires a direct 200, not a redirect');
    const checks = [...check.run.matchAll(/^\s*check (\S+) '([^']+)'$/gm)];
    assert.deepEqual(
      checks.map(([, page]) => page),
      [
        '""',
        'play',
        'storybook/',
        'storybook/index.json',
        'badges/accessibility.json',
        'robots.txt',
        'sitemap.xml',
      ],
    );
    const ogUrl = `property="og:url" content="${address}"`;
    assert.deepEqual(
      checks.slice(0, 2).map(([, , text]) => text),
      [ogUrl, ogUrl],
    );
    assert.deepEqual(
      checks.slice(-2).map(([, , text]) => text),
      [`Sitemap: ${address}sitemap.xml`, `<loc>${address}</loc>`],
    );
  });

  // A shallow clone dates every file to the newest commit, so the build would leave lastmod out.
  test("build the site from the full history, for the sitemap's lastmod, and check its files", () => {
    const { steps } = workflow('site.yml').jobs.build;
    assert.equal(steps.find(isCheckout).with['fetch-depth'], 0);
    const check = steps.find((step) => step.name === 'Check robots.txt and the sitemap');
    assert.ok(check, 'site.yml checks robots.txt and the sitemap');
    const staging = steps.findIndex((step) => /stage-pages\.cjs/.test(step.run ?? ''));
    assert.ok(steps.indexOf(check) > staging, 'after staging the site');
    assert.equal(check.env.SITE_URL, '${{ inputs.site-url }}');
  });

  test('queue deploys, and previews with their cleanup, without canceling any', () => {
    const group = (job) => job.concurrency.group.replace(/\$\{\{.*\}\}$/, '');
    assert.equal(group(preview.jobs.preview), 'cloudflare-preview-');
    assert.equal(group(cleanup.jobs.cleanup), 'cloudflare-preview-');
    for (const [name, job] of tokenJobs) {
      assert.equal(job.concurrency['cancel-in-progress'], false, name);
      assert.equal(job.concurrency.queue, 'max', name);
    }
  });
});

describe('the health check', () => {
  const { run } = ci.jobs['cloudflare-health'].steps[0];
  const hasBash = !spawnSync('bash', ['--version']).error;
  const pages = {
    'index.html': `<meta property="og:url" content="${address}" />`,
    'play.html': `<meta property="og:url" content="${address}" />`,
    'storybook/index.html': '<title>storybook - Storybook</title>',
    'storybook/index.json': '{"v":5,"entries":{}}',
    'badges/accessibility.json': '{"schemaVersion":1}',
    'robots.txt': `User-agent: *\nSitemap: ${address}sitemap.xml\n`,
    'sitemap.xml': `<urlset><url><loc>${address}</loc></url></urlset>\n`,
  };

  /**
   * Runs the step as Actions does, against `files` served the way wrangler.jsonc serves them, with
   * the first `failures` requests failing to connect, and returns its exit status and output.
   */
  function runCheck(t, files, failures = 0) {
    const directory = mkdtempSync(path.join(tmpdir(), 'life-cloudflare-health-'));
    t.after(() => rmSync(directory, { recursive: true, force: true }));
    const site = path.join(directory, 'site');
    for (const [file, text] of Object.entries(files)) {
      mkdirSync(path.dirname(path.join(site, file)), { recursive: true });
      writeFileSync(path.join(site, file), text);
    }
    const stubs = `
      sleep() { :; }
      curl() {
        local page="\${!#}"
        page="\${page#${address}}"
        echo x >> "$CALLS"
        if [ "$(wc -l < "$CALLS")" -le "$FAILURES" ]; then printf 000; return 6; fi
        local file="$SITE/index.html"
        if [ -n "$page" ] && [ -f "$SITE/$page" ]; then file="$SITE/$page"
        elif [ -n "$page" ] && [ -f "$SITE/$page.html" ]; then file="$SITE/$page.html"
        elif [ -n "$page" ] && [ -f "$SITE/\${page}index.html" ]; then file="$SITE/\${page}index.html"
        fi
        cp "$file" response
        printf 200
      }
    `;
    const result = spawnSync(
      'bash',
      ['--noprofile', '--norc', '-eo', 'pipefail', '-c', stubs + run],
      {
        cwd: directory,
        encoding: 'utf8',
        env: {
          ...process.env,
          SITE: site,
          FAILURES: String(failures),
          CALLS: path.join(directory, 'calls'),
        },
      },
    );
    return { status: result.status, output: result.stdout + result.stderr };
  }

  test('tries again after a connection error', { skip: !hasBash }, (t) => {
    const { status, output } = runCheck(t, pages, 2);
    assert.equal(status, 0, output);
    assert.match(output, /attempt 1: HTTP 000/);
    assert.match(output, new RegExp(`${address}, attempt 3: HTTP 200`));
  });

  test('fails when a missing file gets the app with a 200', { skip: !hasBash }, (t) => {
    for (const [missing, text] of [
      ['badges/accessibility.json', '"schemaVersion"'],
      ['sitemap.xml', `<loc>${address}</loc>`],
    ]) {
      const without = Object.fromEntries(
        Object.entries(pages).filter(([file]) => file !== missing),
      );
      const { status, output } = runCheck(t, without);
      assert.equal(status, 1, output);
      assert.ok(output.includes(`${missing}, attempt 5: HTTP 200`), output);
      assert.ok(output.includes(`::error::${address}${missing} didn't return 200 with ${text}`));
    }
  });
});
