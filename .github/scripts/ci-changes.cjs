const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const browserProjects = [
  'core',
  'util',
  'api',
  'i18n',
  'ui',
  'ui-grid',
  'ui-patterns',
  'ui-controls',
  'app',
  'storybook',
].map((name) => `@game-of-life/${name}`);

function isDocumentation(file) {
  return file.endsWith('.md');
}

// `deploy` is true for a push to master, which always builds the site and deploys it to Cloudflare
// after the page scans, even for documentation, so a deploy that skips itself because master moved
// on is always followed by one.
function selectJobs(files, affectedProjects, forceAll = false, deploy = false) {
  const changed = files.filter((file) => !isDocumentation(file));
  const matches = (pattern) => changed.some((file) => pattern.test(file));
  const routing = matches(
    /^\.github\/(?:scripts\/ci-changes(?:\.spec)?\.cjs|workflows\/run-tests\.yml)$/,
  );
  const all = forceAll || routing;
  const runtime =
    all || matches(/^(?:package(?:-lock)?\.json|nx\.json|tsconfig[^/]*\.json|\.npmrc|\.nvmrc)$/);
  const workspace =
    runtime ||
    matches(
      /^(?:\.oxlintrc(?:\.(?:a11y|i18n|jsdoc))?\.json|tools\/(?:a11y|i18n)\/[^/]+|tools\/(?:i18n|jsdoc-scope)-plugin\.mjs|vite\.config\.[^/]+|vitest[^/]*\.(?:mts|ts))$/,
    );
  const projects = browserProjects.filter(
    (project) => workspace || (changed.length > 0 && affectedProjects.includes(project)),
  );
  const app = projects.includes('@game-of-life/app');
  const serverWorkflow = matches(/^\.github\/workflows\/(?:server-identity|hosted-database)\.yml$/);
  const server =
    runtime || serverWorkflow || matches(/^packages\/server\/(?!cloudflare\/|Dockerfile\.hosted$)/);
  const terraform =
    all ||
    serverWorkflow ||
    matches(/^\.github\/workflows\/hosted-infrastructure\.yml$/) ||
    matches(/^infra\//) ||
    (affectedProjects.includes('hosted-infrastructure') && changed.length > 0);
  return {
    projects: projects.join(','),
    workspace: projects.length > 0,
    server,
    terraform,
    hosted: server || app || matches(/^(?:packages\/server\/|\.dockerignore$)/),
    database: server || terraform,
    identity: server || app || matches(/^\.github\/workflows\/identity-e2e\.yml$/),
    pages:
      deploy ||
      all ||
      projects.includes('@game-of-life/app') ||
      projects.includes('@game-of-life/storybook') ||
      matches(
        /^\.github\/(?:workflows\/(?:deploy-pages|cleanup-pr-preview|site)\.yml|scripts\/(?:a11y-badge|a11y-report|badge|bundle-size|coverage-badge|pr-previews|stage-pages)(?:\.spec)?\.cjs)$/,
      ),
    codeql:
      runtime ||
      matches(/\.(?:[cm]?[jt]sx?|json)$/) ||
      matches(/^\.github\/workflows\/codeql-analysis\.yml$/),
    guard:
      all ||
      matches(
        /^(?:packages\/|src\/|public\/|index\.html$|vite\.config\.ts$|\.github\/workflows\/canonical-path-guard\.yml$)/,
      ),
  };
}

function comparison(eventName, event, head, git) {
  if (eventName === 'pull_request') {
    return {
      base: git(['merge-base', event.pull_request.base.sha, head]).trim(),
      head,
      forceAll: false,
    };
  }
  if (eventName === 'push') {
    if (!event.before || /^0+$/.test(event.before)) return { base: head, head, forceAll: true };
    return { base: event.before, head, forceAll: false };
  }
  if (eventName === 'workflow_dispatch') return { base: head, head, forceAll: true };
  throw new Error(`Unsupported CI event: ${eventName}`);
}

function findAffectedProjects(files, run = execFileSync) {
  const sourceFiles = files.filter((file) => !isDocumentation(file));
  if (sourceFiles.length === 0) return [];
  const nxPackage = require('nx/package.json');
  const nx = path.resolve(path.dirname(require.resolve('nx/package.json')), nxPackage.bin.nx);
  return JSON.parse(
    run(
      process.execPath,
      [nx, 'show', 'projects', '--affected', `--files=${sourceFiles.join(',')}`, '--json'],
      {
        encoding: 'utf8',
        env: { ...process.env, NX_DAEMON: 'false', NX_TUI: 'false' },
      },
    ),
  );
}

function main() {
  const git = (args) => execFileSync('git', args, { encoding: 'utf8' });
  const event = JSON.parse(fs.readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8'));
  const { base, head, forceAll } = comparison(
    process.env.GITHUB_EVENT_NAME,
    event,
    process.env.GITHUB_SHA,
    git,
  );
  const files = forceAll
    ? []
    : git(['diff', '--name-only', '--no-renames', '-z', base, head]).split('\0').filter(Boolean);
  const affected = forceAll ? [] : findAffectedProjects(files);
  const deploy = process.env.GITHUB_EVENT_NAME === 'push';
  const selection = selectJobs(files, affected, forceAll, deploy);
  fs.appendFileSync(
    process.env.GITHUB_OUTPUT,
    Object.entries(selection)
      .map(([key, value]) => `${key}=${value}\n`)
      .join(''),
  );
  console.log(JSON.stringify({ base, head, files, affected, selection }, null, 2));
}

if (require.main === module) main();
module.exports = { browserProjects, selectJobs, comparison, findAffectedProjects };
