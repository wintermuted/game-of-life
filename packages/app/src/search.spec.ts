import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { build } from 'vite';
import { afterEach, describe, expect, test } from 'vitest';
import { hosting, type HostingSettings, readBasePath } from './hosting';
import { localizedShell } from './i18n/shell';
import {
  fileUrl,
  isListed,
  lastChange,
  LEFT_OUT_FILES,
  robotsTxt,
  routeUrl,
  SEARCH_ROUTES,
  searchFiles,
  sitemapRoutes,
  sitemapXml,
} from './search';

const APP = path.resolve(import.meta.dirname, '..');
const SITE = 'https://game-of-life.jnyeholt.io/';
const UNDER_A_PATH = 'https://example.org/life/';
const LISTED = ['/', '/play', '/play/select', '/explore', '/about'];

const folders: string[] = [];
afterEach(async () => {
  await Promise.all(
    folders.splice(0).map((folder) => rm(folder, { recursive: true, force: true })),
  );
});

/** Returns a new empty folder, which the test removes afterwards. */
async function tempFolder(): Promise<string> {
  const folder = await mkdtemp(path.join(tmpdir(), 'life-search-'));
  folders.push(folder);
  return folder;
}

describe('robotsTxt', () => {
  test('lets every crawler in for search and AI answers, and names the sitemap', () => {
    expect(robotsTxt(UNDER_A_PATH)).toBe(
      [
        'User-agent: *',
        'Content-Signal: search=yes, ai-input=yes',
        'Allow: /',
        '',
        'Sitemap: https://example.org/life/sitemap.xml',
        '',
      ].join('\n'),
    );
  });
});

describe('SEARCH_ROUTES', () => {
  test("lists or leaves out every path of App.tsx's router, and no other", () => {
    const app = readFileSync(path.join(APP, 'src', 'app', 'App.tsx'), 'utf8');
    const paths = [...app.matchAll(/<Route\b[^>]*?\bpath="([^"]+)"/g)].map(([, route]) => route);
    expect(paths.length).toBeGreaterThan(0);
    expect(SEARCH_ROUTES.map(({ path: route }) => route).sort()).toStrictEqual(paths.sort());
  });

  test("lists the public pages and leaves out views of the reader's own data", () => {
    expect(SEARCH_ROUTES.filter(isListed).map(({ path: route }) => route)).toStrictEqual(LISTED);
    for (const route of SEARCH_ROUTES.filter((entry) => !isListed(entry)))
      expect(route).toHaveProperty('leftOut', expect.stringMatching(/\.$/));
  });

  test('dates each listed page from files that exist', () => {
    for (const { path: route, sources } of SEARCH_ROUTES.filter(isListed)) {
      expect(sources, route).toContain('src/i18n/locales/en.ts');
      for (const source of sources) expect(existsSync(path.join(APP, source)), source).toBe(true);
    }
    // CI's test job checks out one commit, which can't date anything, and the site build all of them.
    const shallow = execFileSync('git', ['rev-parse', '--is-shallow-repository'], {
      cwd: APP,
      encoding: 'utf8',
    }).trim();
    const explore = SEARCH_ROUTES.filter(isListed).find(({ path: route }) => route === '/explore');
    const lastmod = lastChange(explore?.sources ?? [], APP);
    if (shallow === 'false')
      expect(lastmod).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:Z|[+-]\d\d:\d\d)$/);
    else expect(lastmod).toBeUndefined();
  });
});

describe('fileUrl and routeUrl', () => {
  test('give the addresses Cloudflare serves pages and routes at', () => {
    expect(fileUrl('index.html', UNDER_A_PATH)).toBe(UNDER_A_PATH);
    expect(fileUrl('play.html', UNDER_A_PATH)).toBe('https://example.org/life/play');
    expect(fileUrl('play/index.html', UNDER_A_PATH)).toBe('https://example.org/life/play/');
    expect(routeUrl('/', UNDER_A_PATH)).toBe(UNDER_A_PATH);
    expect(routeUrl('/play/select', UNDER_A_PATH)).toBe('https://example.org/life/play/select');
  });
});

describe('sitemapRoutes', () => {
  const pages = ['index.html', 'play.html', 'play/index.html', 'index.en.html', 'index.es.html'];

  test('lists each public route at its address, with every page the build writes accounted for', () => {
    const listed = sitemapRoutes([...pages, 'assets/index.js', 'robots.txt'], UNDER_A_PATH);
    expect(listed.map(({ url }) => url)).toStrictEqual(
      LISTED.map((route) => routeUrl(route, UNDER_A_PATH)),
    );
  });

  test('leaves out /play/ and the language shells, each with a reason', () => {
    for (const file of ['play/index.html', 'index.en.html', 'index.en-XA.html']) {
      const entry = LEFT_OUT_FILES.find(({ pattern }) => pattern.test(file));
      expect(entry?.leftOut, file).toMatch(/\.$/);
    }
    expect(LEFT_OUT_FILES.some(({ pattern }) => pattern.test('index.html'))).toBe(false);
  });

  test("accepts a left-out route's own page, and fails on a page it can't account for", () => {
    expect(() => sitemapRoutes([...pages, 'settings.html'], SITE)).not.toThrow();
    expect(() => sitemapRoutes([...pages, 'help.html'], SITE)).toThrow(/help\.html/);
    expect(() => sitemapRoutes([...pages, 'storybook/index.html'], SITE)).toThrow();
  });

  test('fails when no route is listed', () => {
    const leftOut = SEARCH_ROUTES.filter((route) => !isListed(route));
    expect(() =>
      sitemapRoutes(['index.html'], SITE, [...leftOut, { path: '/', leftOut: 'x' }]),
    ).toThrow(/no page/);
  });
});

describe('sitemapXml', () => {
  test('lists each page with its lastmod when known, escaped for XML', () => {
    expect(
      sitemapXml([
        { url: SITE, lastmod: '2026-12-29T11:01:03-08:00' },
        { url: 'https://example.org/?a=1&b=2' },
      ]),
    ).toBe(`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>https://game-of-life.jnyeholt.io/</loc>
    <lastmod>2026-12-29T11:01:03-08:00</lastmod>
  </url>
  <url>
    <loc>https://example.org/?a=1&amp;b=2</loc>
  </url>
</urlset>
`);
  });
});

// Each test starts about ten Git processes, which can take a while on Windows.
describe('lastChange', { timeout: 30_000 }, () => {
  /** Runs Git in a folder, committing at `date` when it's given. */
  function git(cwd: string, args: string[], date?: string): void {
    execFileSync(
      'git',
      [
        '-c',
        'user.name=Test',
        '-c',
        'user.email=test@example.com',
        '-c',
        'commit.gpgsign=false',
        ...args,
      ],
      {
        cwd,
        stdio: 'ignore',
        env: { ...process.env, GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date },
      },
    );
  }

  /** Returns a new repository whose `page.txt` last changed in 2026 and `other.txt` in 2027. */
  async function repository(): Promise<string> {
    const folder = await tempFolder();
    git(folder, ['init', '-q']);
    await writeFile(path.join(folder, 'page.txt'), 'one');
    git(folder, ['add', '.']);
    git(folder, ['commit', '-q', '-m', 'Add the page'], '2026-01-02T03:04:05+00:00');
    await writeFile(path.join(folder, 'page.txt'), 'two');
    git(folder, ['commit', '-q', '-am', 'Change the page'], '2026-06-07T08:09:10-07:00');
    await writeFile(path.join(folder, 'other.txt'), 'other');
    git(folder, ['add', '.']);
    git(folder, ['commit', '-q', '-m', 'Add another file'], '2027-01-01T00:00:00+01:00');
    return folder;
  }

  test("dates files to their newest commit, not another file's or the build's", async () => {
    const folder = await repository();
    expect(lastChange(['page.txt'], folder)).toBe('2026-06-07T08:09:10-07:00');
    expect(lastChange(['page.txt', 'other.txt'], folder)).toBe('2027-01-01T00:00:00+01:00');
  });

  test('dates a change merged from a branch to its merge, not to the earlier branch commit', async () => {
    const folder = await repository();
    git(folder, ['checkout', '-q', '-b', 'feature']);
    await writeFile(path.join(folder, 'page.txt'), 'three');
    git(
      folder,
      ['commit', '-q', '-am', 'Change the page on a branch'],
      '2027-02-01T00:00:00-08:00',
    );
    git(folder, ['checkout', '-q', '-']);
    git(
      folder,
      ['merge', '-q', '--no-ff', '-m', 'Merge the branch', 'feature'],
      '2027-03-01T00:00:00-08:00',
    );
    expect(lastChange(['page.txt'], folder)).toBe('2027-03-01T00:00:00-08:00');
  });

  test("can't tell without paths, without a commit to them, outside Git or in a shallow clone", async () => {
    const folder = await repository();
    expect(lastChange([], folder)).toBeUndefined();
    expect(lastChange(['missing.txt'], folder)).toBeUndefined();
    expect(lastChange(['page.txt'], await tempFolder())).toBeUndefined();
    const shallow = path.join(await tempFolder(), 'shallow');
    const source = `file:///${folder.replaceAll('\\', '/').replace(/^\//, '')}`;
    git(path.dirname(shallow), ['clone', '-q', '--depth', '1', source, shallow]);
    expect(lastChange(['page.txt'], shallow)).toBeUndefined();
  });
});

describe('a build with the search plugin', { timeout: 30_000 }, () => {
  /** Builds a small site with `settings`, with the plugins vite.config.mts uses, and returns its folder. */
  async function buildSite(settings: HostingSettings): Promise<string> {
    const root = await tempFolder();
    await mkdir(path.join(root, 'public'));
    await writeFile(
      path.join(root, 'index.html'),
      '<!doctype html>\n<html>\n  <head><title>Life</title></head>\n  <body>\n    <script type="module" src="/main.js"></script>\n  </body>\n</html>\n',
    );
    await writeFile(path.join(root, 'main.js'), 'document.title = "Life";\n');
    await build({
      root,
      configFile: false,
      logLevel: 'silent',
      base: readBasePath(settings),
      plugins: [localizedShell(), hosting(settings), searchFiles(settings)],
    });
    return path.join(root, 'dist');
  }

  test("writes robots.txt and the sitemap for the site's address, after every page", async () => {
    const dist = await buildSite({ SITE_URL: UNDER_A_PATH });
    expect(await readFile(path.join(dist, 'robots.txt'), 'utf8')).toBe(robotsTxt(UNDER_A_PATH));
    // The build's folder isn't in Git, so it can't date the pages.
    expect(await readFile(path.join(dist, 'sitemap.xml'), 'utf8')).toBe(
      sitemapXml(LISTED.map((route) => ({ url: routeUrl(route, UNDER_A_PATH) }))),
    );
    expect(existsSync(path.join(dist, 'index.es.html'))).toBe(true);
  });

  test('writes neither without the address', async () => {
    const dist = await buildSite({});
    expect(existsSync(path.join(dist, 'index.html'))).toBe(true);
    expect(existsSync(path.join(dist, 'robots.txt'))).toBe(false);
    expect(existsSync(path.join(dist, 'sitemap.xml'))).toBe(false);
  });
});

describe('_headers', () => {
  const headers = readFileSync(path.join(APP, 'public', '_headers'), 'utf8').replaceAll('\r', '');

  test('keeps every workers.dev address, such as a preview, out of search results', () => {
    expect(headers).toContain(
      '\nhttps://:version.:subdomain.workers.dev/*\n  X-Robots-Tag: noindex\n',
    );
  });

  test('keeps Storybook out of search results', () => {
    expect(headers).toContain('\n/storybook/*\n  X-Robots-Tag: noindex\n');
  });
});
