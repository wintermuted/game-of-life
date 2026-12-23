const assert = require('node:assert/strict');
const { describe, test } = require('node:test');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');
const {
  browserProjects,
  selectJobs,
  comparison,
  findAffectedProjects,
} = require('./ci-changes.cjs');

describe('Nx affected file selection', () => {
  test('removes Markdown before computing affected projects in a mixed change', () => {
    let called = false;
    const result = findAffectedProjects(
      ['packages/app/README.md', 'packages/server/Dockerfile.hosted'],
      (_command, args) => {
        called = true;
        assert.ok(args.includes('--files=packages/server/Dockerfile.hosted'));
        assert.ok(!args.some((arg) => arg.includes('README.md')));
        return '["@game-of-life/server"]';
      },
    );
    assert.equal(called, true);
    assert.deepEqual(result, ['@game-of-life/server']);
    const jobs = selectJobs(
      ['packages/app/README.md', 'packages/server/Dockerfile.hosted'],
      result,
    );
    assert.equal(jobs.hosted, true);
    assert.equal(jobs.workspace, false);
    assert.equal(jobs.pages, false);
    assert.equal(jobs.identity, false);
  });

  test('does not invoke Nx for documentation alone', () => {
    assert.deepEqual(
      findAffectedProjects(['packages/app/README.md'], () => {
        assert.fail('Nx must not run for Markdown-only changes');
      }),
      [],
    );
  });

  test('real Nx graph keeps mixed docs/hosted changes out of browser jobs', () => {
    const files = ['packages/app/README.md', 'packages/server/Dockerfile.hosted'];
    const projects = findAffectedProjects(files);
    assert.ok(projects.includes('@game-of-life/server'));
    assert.ok(!projects.includes('@game-of-life/app'));
    assert.ok(!projects.includes('@game-of-life/storybook'));
    const jobs = selectJobs(files, projects);
    assert.equal(jobs.workspace, false);
    assert.equal(jobs.pages, false);
    assert.equal(jobs.identity, false);
    assert.equal(jobs.hosted, true);
  });

  test('real Nx graph excludes infrastructure for browser-only shared configuration', () => {
    for (const file of [
      '.oxlintrc.json',
      '.oxlintrc.a11y.json',
      '.oxlintrc.i18n.json',
      '.oxlintrc.jsdoc.json',
      'tools/a11y/pages.mjs',
      'tools/i18n/pseudo-locale-page.ts',
      'tools/i18n-plugin.mjs',
      'tools/jsdoc-scope-plugin.mjs',
      'vitest.coverage.config.mts',
    ]) {
      const projects = findAffectedProjects([file]);
      assert.ok(!projects.includes('hosted-infrastructure'), file);
      const jobs = selectJobs([file], projects);
      assert.equal(jobs.workspace, true, file);
      assert.equal(jobs.terraform, false, file);
      assert.equal(jobs.database, false, file);
    }
  });

  test('real Nx graph routes Pixel Art editor-only changes away from Pages and app E2E', () => {
    const files = ['packages/pixel-art-app/src/editor/PixelCanvas.tsx'];
    const projects = findAffectedProjects(files);
    assert.deepEqual(projects, ['@game-of-life/pixel-art-app']);
    const jobs = selectJobs(files, projects);
    assert.equal(jobs.projects, '@game-of-life/pixel-art-app');
    assert.equal(jobs.workspace, true);
    assert.equal(jobs.pages, false);
    assert.equal(jobs.identity, false);
    assert.equal(jobs.hosted, false);
    assert.equal(jobs.server, false);
  });

  test('real Nx graph keeps Pages for shared grid changes and validates the Pixel Art app', () => {
    const files = ['packages/ui-grid/src/canvas.ts'];
    const projects = findAffectedProjects(files);
    const jobs = selectJobs(files, projects);
    assert.ok(jobs.projects.split(',').includes('@game-of-life/pixel-art-app'));
    assert.ok(jobs.projects.split(',').includes('@game-of-life/app'));
    assert.equal(jobs.pages, true);
    assert.equal(jobs.identity, true);
  });

  test('canvas extension module edits run the Pixel Art tests without Pages', () => {
    const files = ['.github/extensions/pixel-art-builder/provider.mjs'];
    const projects = findAffectedProjects(files);
    const jobs = selectJobs(files, projects);
    assert.equal(jobs.projects, '@game-of-life/pixel-art-app');
    assert.equal(jobs.workspace, true);
    assert.equal(jobs.codeql, true);
    assert.equal(jobs.pages, false);
    assert.equal(jobs.identity, false);
    assert.equal(jobs.hosted, false);
  });

  test('real Nx graph retains infrastructure and manual-operation contract inputs', () => {
    for (const file of [
      'infra/terraform/hosted-development/ci/guards.mjs',
      '.github/workflows/hosted-infrastructure.yml',
      'package-lock.json',
    ]) {
      const projects = findAffectedProjects([file]);
      assert.ok(projects.includes('hosted-infrastructure'), file);
      const jobs = selectJobs([file], projects);
      assert.equal(jobs.terraform, true, file);
      assert.equal(jobs.database, true, file);
    }
  });
});

describe('CI job selection', () => {
  test('skips expensive checks for root and package documentation', () => {
    const result = selectJobs(
      ['README.md', 'packages/server/docs/local-identity.md'],
      browserProjects,
    );
    assert.equal(result.projects, '');
    for (const [job, enabled] of Object.entries(result)) {
      if (job !== 'projects') assert.equal(enabled, false, job);
    }
  });

  test('uses Nx transitive browser dependents without activating independent server checks', () => {
    const result = selectJobs(
      ['packages/core/src/core/game.ts'],
      [
        '@game-of-life/core',
        '@game-of-life/util',
        '@game-of-life/api',
        '@game-of-life/app',
        '@game-of-life/storybook',
      ],
    );
    assert.equal(
      result.projects,
      '@game-of-life/core,@game-of-life/util,@game-of-life/api,@game-of-life/app,@game-of-life/storybook',
    );
    assert.equal(result.identity, true);
    assert.equal(result.hosted, true);
    assert.equal(result.pages, true);
    assert.equal(result.server, false);
    assert.equal(result.terraform, false);
  });

  test('does not run app E2E for a Storybook-only change', () => {
    const result = selectJobs(
      ['packages/storybook/src/example.stories.tsx'],
      ['@game-of-life/storybook'],
    );
    assert.equal(result.pages, true);
    assert.equal(result.workspace, true);
    assert.equal(result.identity, false);
    assert.equal(result.hosted, false);
  });

  test('routes server changes without rebuilding the browser workspace or Pages', () => {
    const result = selectJobs(['packages/server/src/server.ts'], ['@game-of-life/server']);
    assert.equal(result.server, true);
    assert.equal(result.database, true);
    assert.equal(result.identity, true);
    assert.equal(result.hosted, true);
    assert.equal(result.workspace, false);
    assert.equal(result.pages, false);
    assert.equal(result.terraform, false);
  });

  test('isolates Cloudflare and hosted Docker changes from local server E2E', () => {
    for (const file of [
      'packages/server/cloudflare/src/index.ts',
      'packages/server/Dockerfile.hosted',
      '.dockerignore',
    ]) {
      const result = selectJobs([file], ['@game-of-life/server']);
      assert.equal(result.hosted, true, file);
      assert.equal(result.server, false, file);
      assert.equal(result.identity, false, file);
      assert.equal(result.pages, false, file);
    }
  });

  test('routes infrastructure changes to Terraform and database isolation only', () => {
    const result = selectJobs(
      ['infra/terraform/hosted-development/main.tf'],
      ['hosted-infrastructure'],
    );
    assert.equal(result.terraform, true);
    assert.equal(result.database, true);
    assert.equal(result.server, false);
    assert.equal(result.hosted, false);
    assert.equal(result.identity, false);
    assert.equal(result.pages, false);
  });

  test('forces all consumers for shared dependency and TypeScript changes', () => {
    for (const file of ['package.json', 'package-lock.json', 'tsconfig.json', 'nx.json']) {
      const result = selectJobs([file], []);
      assert.equal(result.projects, browserProjects.join(','), file);
      assert.equal(result.identity, true, file);
      assert.equal(result.hosted, true, file);
      assert.equal(result.server, true, file);
      assert.equal(result.pages, true, file);
    }
  });

  test('revalidates each workflow when its definition changes', () => {
    const expectations = {
      'server-identity': ['server', 'hosted', 'terraform', 'database'],
      'hosted-database': ['server', 'hosted', 'terraform', 'database'],
      'identity-e2e': ['identity'],
      'deploy-pages': ['pages'],
      'codeql-analysis': ['codeql'],
      'canonical-path-guard': ['guard'],
    };
    for (const [workflow, jobs] of Object.entries(expectations)) {
      const result = selectJobs([`.github/workflows/${workflow}.yml`], []);
      for (const job of jobs) assert.equal(result[job], true, `${workflow}: ${job}`);
    }
  });

  test('revalidates all routing on detector or coordinator changes and manual runs', () => {
    for (const file of [
      '.github/scripts/ci-changes.cjs',
      '.github/scripts/ci-changes.spec.cjs',
      '.github/workflows/run-tests.yml',
    ]) {
      const result = selectJobs([file], []);
      for (const [job, enabled] of Object.entries(result)) {
        assert.ok(enabled, `${file}: ${job}`);
      }
    }
    assert.deepEqual(selectJobs([], [], true), selectJobs(['.github/scripts/ci-changes.cjs'], []));
  });

  test('includes MDX and deleted/renamed source paths rather than treating them as prose', () => {
    assert.equal(
      selectJobs(['packages/storybook/src/Guide.mdx'], ['@game-of-life/storybook']).pages,
      true,
    );
    assert.equal(
      selectJobs(['packages/app/src/deleted.tsx'], ['@game-of-life/app']).identity,
      true,
    );
    assert.equal(selectJobs(['src/legacy.tsx'], []).guard, true);
  });

  test('runs Pages for badge and staging scripts but not unrelated CI scripts', () => {
    assert.equal(selectJobs(['.github/scripts/stage-pages.cjs'], []).pages, true);
    assert.equal(selectJobs(['.github/scripts/setup.cjs'], []).pages, false);
  });
});

describe('CI comparison range', () => {
  test('uses the PR merge base and checked-out merge commit', () => {
    const git = (args) => {
      assert.deepEqual(args, ['merge-base', 'target-sha', 'merge-sha']);
      return 'ancestor-sha\n';
    };
    assert.deepEqual(
      comparison(
        'pull_request',
        { pull_request: { base: { sha: 'target-sha' } } },
        'merge-sha',
        git,
      ),
      { base: 'ancestor-sha', head: 'merge-sha', forceAll: false },
    );
  });

  test('compares the full push range, not just the last commit', () => {
    assert.deepEqual(comparison('push', { before: 'previous-sha' }, 'head-sha'), {
      base: 'previous-sha',
      head: 'head-sha',
      forceAll: false,
    });
  });

  test('runs everything for initial pushes and explicit manual dispatch', () => {
    assert.equal(comparison('push', { before: '0'.repeat(40) }, 'head').forceAll, true);
    assert.equal(comparison('workflow_dispatch', {}, 'head').forceAll, true);
    assert.throws(() => comparison('unknown', {}, 'head'), /Unsupported CI event/);
  });
});

describe('CI detector command', () => {
  test('writes job outputs for docs and manual runs, but fails on missing history or Nx graphs', () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'life-ci-routing-'));
    const git = (...args) =>
      execFileSync('git', args, { cwd: directory, encoding: 'utf8', stdio: 'pipe' }).trim();
    const output = path.join(directory, 'output');
    const eventFile = path.join(directory, 'event.json');
    const invoke = (eventName, event, head) => {
      fs.writeFileSync(eventFile, JSON.stringify(event));
      if (fs.existsSync(output)) fs.unlinkSync(output);
      return spawnSync(process.execPath, [path.join(__dirname, 'ci-changes.cjs')], {
        cwd: directory,
        encoding: 'utf8',
        env: {
          ...process.env,
          GITHUB_EVENT_NAME: eventName,
          GITHUB_EVENT_PATH: eventFile,
          GITHUB_SHA: head,
          GITHUB_OUTPUT: output,
        },
      });
    };
    const readOutputs = () =>
      Object.fromEntries(
        fs
          .readFileSync(output, 'utf8')
          .trimEnd()
          .split('\n')
          .map((line) => line.split('=')),
      );
    try {
      git('init', '--quiet');
      git('config', 'user.name', 'CI Fixture');
      git('config', 'user.email', 'ci@example.invalid');
      fs.writeFileSync(path.join(directory, 'README.md'), 'Initial docs\n');
      git('add', 'README.md');
      git('commit', '--quiet', '-m', 'Initial docs');
      const base = git('rev-parse', 'HEAD');
      fs.writeFileSync(path.join(directory, 'README.md'), 'Updated docs\n');
      git('add', 'README.md');
      git('commit', '--quiet', '-m', 'Update docs');
      const head = git('rev-parse', 'HEAD');

      const docs = invoke('push', { before: base }, head);
      assert.equal(docs.status, 0, docs.stderr);
      assert.deepEqual(
        readOutputs(),
        Object.fromEntries(
          Object.entries(selectJobs(['README.md'], [])).map(([key, value]) => [key, String(value)]),
        ),
      );

      const manual = invoke('workflow_dispatch', {}, head);
      assert.equal(manual.status, 0, manual.stderr);
      assert.deepEqual(
        readOutputs(),
        Object.fromEntries(
          Object.entries(selectJobs([], [], true)).map(([key, value]) => [key, String(value)]),
        ),
      );

      const missing = invoke('push', { before: 'a'.repeat(40) }, head);
      assert.notEqual(missing.status, 0);
      assert.equal(fs.existsSync(output), false);

      fs.writeFileSync(path.join(directory, 'source.ts'), 'export {};\n');
      git('add', 'source.ts');
      git('commit', '--quiet', '-m', 'Add source without an Nx workspace');
      const noGraph = invoke('push', { before: head }, git('rev-parse', 'HEAD'));
      assert.notEqual(noGraph.status, 0);
      assert.equal(fs.existsSync(output), false);
    } finally {
      fs.rmSync(directory, { recursive: true, force: true });
    }
  });
});
