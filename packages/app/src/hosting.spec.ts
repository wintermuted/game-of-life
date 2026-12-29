import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { build } from 'vite';
import { afterEach, describe, expect, test } from 'vitest';
import redirectHtml from '../public/404.html?raw';
import {
  countSegments,
  hosting,
  type HostingSettings,
  PAGE_COPIES,
  readBasePath,
  readMovedNotice,
  readSiteUrl,
  render404,
  renderSiteUrl,
  SITE_URL_TOKEN,
} from './hosting';

const SITE = 'https://example.org/repo-name/';

describe('readSiteUrl', () => {
  test('returns the address ending in a slash, or undefined when it is not set', () => {
    expect(readSiteUrl('https://example.org')).toBe('https://example.org/');
    expect(readSiteUrl('https://example.org/repo-name')).toBe(SITE);
    expect(readSiteUrl(SITE)).toBe(SITE);
    expect(readSiteUrl(undefined)).toBeUndefined();
    expect(readSiteUrl('')).toBeUndefined();
  });

  test.each([
    'example.org',
    'http://example.org/',
    'https://user:secret@example.org/',
    'https://example.org/?ref=1',
    'https://example.org/?',
    'https://example.org/#top',
  ])('fails the build for %s', (value) => {
    expect(() => readSiteUrl(value)).toThrow(/^SITE_URL /);
  });
});

describe('readBasePath', () => {
  test.each<[HostingSettings, string]>([
    [{}, '/'],
    [{ SITE_URL: 'https://example.org/' }, '/'],
    [{ SITE_URL: 'https://example.org/repo-name' }, '/repo-name/'],
    [{ VITE_BASE_URL: '/' }, '/'],
    [{ VITE_BASE_URL: '/previews/pr-12' }, '/previews/pr-12/'],
    [{ SITE_URL: SITE, VITE_BASE_URL: '/repo-name/previews/pr-12/' }, '/repo-name/previews/pr-12/'],
  ])('builds %o for %s', (settings, base) => {
    expect(readBasePath(settings)).toBe(base);
  });

  test.each(['repo-name/', '//cdn.example.org/', '/repo-name?x=1', '/a\\b', SITE])(
    'fails the build for the base path %s',
    (value) => {
      expect(() => readBasePath({ VITE_BASE_URL: value })).toThrow(/^VITE_BASE_URL /);
    },
  );

  test('fails the build for an invalid site address', () => {
    expect(() => readBasePath({ SITE_URL: 'http://example.org/' })).toThrow(/^SITE_URL /);
  });
});

describe('readMovedNotice', () => {
  test('returns the new address and the last day, or undefined when neither is set', () => {
    expect(
      readMovedNotice({ MOVED_TO: 'https://new.example', MOVED_UNTIL: '2027-03-28' }),
    ).toStrictEqual({ to: 'https://new.example/', until: '2027-03-28' });
    expect(readMovedNotice({ SITE_URL: SITE })).toBeUndefined();
  });

  test.each<[HostingSettings, RegExp]>([
    [{ MOVED_TO: 'https://new.example/' }, /set together/],
    [{ MOVED_UNTIL: '2027-03-28' }, /set together/],
    [{ MOVED_TO: 'http://new.example/', MOVED_UNTIL: '2027-03-28' }, /^MOVED_TO /],
    [{ MOVED_TO: 'https://new.example/', MOVED_UNTIL: '28/03/2027' }, /^MOVED_UNTIL /],
    [{ MOVED_TO: 'https://new.example/', MOVED_UNTIL: '2027-02-30' }, /^MOVED_UNTIL /],
  ])('fails the build for %o', (settings, message) => {
    expect(() => readMovedNotice(settings)).toThrow(message);
  });
});

describe('renderSiteUrl', () => {
  const html = `<head>\n    <meta property="og:url" content="${SITE_URL_TOKEN}" />\n    <title>Life</title>\n</head>`;

  test('puts the site address in place of the token', () => {
    expect(renderSiteUrl(html, SITE)).toBe(
      `<head>\n    <meta property="og:url" content="${SITE}" />\n    <title>Life</title>\n</head>`,
    );
  });

  test('drops the tags that hold the token when there is no address', () => {
    expect(renderSiteUrl(html, undefined)).toBe('<head>\n    <title>Life</title>\n</head>');
  });
});

describe('render404', () => {
  test.each([
    ['/', 0],
    ['/repo-name/', 1],
    ['/org/repo-name/', 2],
  ])('keeps the segments of %s', (base, segments) => {
    expect(countSegments(base)).toBe(segments);
    expect(render404(redirectHtml, base)).toContain(`var baseSegments = ${segments};`);
  });

  test('fails the build when 404.html has nothing to set', () => {
    expect(() => render404('<html></html>', '/')).toThrow(/baseSegments/);
  });
});

describe('a build with the hosting plugin', () => {
  const roots: string[] = [];
  afterEach(async () => {
    await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
  });

  /** Builds a small site with `settings`, as vite.config.mts does, and returns its files. */
  async function buildSite(settings: HostingSettings) {
    const root = await mkdtemp(path.join(tmpdir(), 'life-hosting-'));
    roots.push(root);
    await mkdir(path.join(root, 'public'));
    await writeFile(
      path.join(root, 'index.html'),
      `<!doctype html>\n<html>\n  <head>\n    <link rel="icon" href="/gol-mark.svg" />\n    <meta property="og:url" content="${SITE_URL_TOKEN}" />\n  </head>\n  <body>\n    <script type="module" src="/main.js"></script>\n  </body>\n</html>\n`,
    );
    await writeFile(path.join(root, 'main.js'), 'document.title = "Life";\n');
    await writeFile(path.join(root, 'public', 'gol-mark.svg'), '<svg></svg>\n');
    await writeFile(path.join(root, 'public', '404.html'), redirectHtml);
    await build({
      root,
      configFile: false,
      logLevel: 'silent',
      base: readBasePath(settings),
      plugins: [hosting(settings)],
    });
    const read = (file: string): Promise<string> => readFile(path.join(root, 'dist', file), 'utf8');
    return {
      index: await read('index.html'),
      copies: await Promise.all(PAGE_COPIES.map(read)),
      notFound: await read('404.html'),
    };
  }

  test('builds for a domain root without settings', async () => {
    const site = await buildSite({});

    expect(site.index).toContain('href="/gol-mark.svg"');
    expect(site.index).not.toContain('og:url');
    expect(site.copies).toStrictEqual(PAGE_COPIES.map(() => site.index));
    expect(site.notFound).toContain('var baseSegments = 0;');
  });

  test("builds under the site address's path", async () => {
    const site = await buildSite({ SITE_URL: SITE });

    expect(site.index).toContain('href="/repo-name/gol-mark.svg"');
    expect(site.index).toContain(`<meta property="og:url" content="${SITE}" />`);
    expect(site.copies).toStrictEqual(PAGE_COPIES.map(() => site.index));
    expect(site.notFound).toContain('var baseSegments = 1;');
  });

  test('builds a preview under its own path, keeping the site address', async () => {
    const site = await buildSite({ SITE_URL: SITE, VITE_BASE_URL: '/repo-name/previews/pr-12/' });

    expect(site.index).toContain('src="/repo-name/previews/pr-12/assets/');
    expect(site.index).toContain(`<meta property="og:url" content="${SITE}" />`);
    expect(site.notFound).toContain('var baseSegments = 3;');
  });
});
